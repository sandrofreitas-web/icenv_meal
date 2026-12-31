import { FormEvent, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { apiRequest } from '../api/client';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import type { MealUser } from '../types';

interface KbArticleSummary {
  slug: string;
  category: string;
  folder_path: string;
  sort_order: number;
  title: string;
  notice: string | null;
  access_scope: 'MEAL_ALL' | 'PRESBITERIO_ONLY';
  is_published: number;
  drive_url: string | null;
  synced_at: string;
}

interface KbArticleDetail extends KbArticleSummary {
  body_markdown: string;
  source_note: string;
}

interface KbContact {
  id: number;
  category: string;
  provider: string;
  scope: string;
  reference_code: string | null;
  channel: string | null;
  notes: string | null;
}

const FOLDER_LABELS: Record<string, string> = {
  '01_MEAL': '01. MEAL e Governança',
  '02_Infraestrutura': '02. Infraestrutura',
  '03_Projetos': '03. Projetos',
  '04_Ministerial': '04. Ministerial',
};

function formatFolderLabel(folderPath: string): string {
  if (!folderPath) return 'Geral';
  if (FOLDER_LABELS[folderPath]) return FOLDER_LABELS[folderPath];
  return folderPath.replace(/_/g, ' ');
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <svg
      className="w-4 h-4 shrink-0 text-secondary"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {open ? (
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1M3 10h18l-1.5 8a2 2 0 0 1-2 1.6H6.5a2 2 0 0 1-2-1.6L3 10Z" />
      ) : (
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
      )}
    </svg>
  );
}

function FileIcon({ active }: { active?: boolean }) {
  return (
    <svg
      className={`w-4 h-4 shrink-0 ${active ? 'text-accent-light' : 'text-neutral-dark/80'}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`w-3.5 h-3.5 shrink-0 text-neutral-dark transition-transform ${open ? 'rotate-90' : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export default function KbIndexPage({ user }: { user?: MealUser }) {
  const canManage = user?.role === 'ADMIN' || user?.role === 'SECRETARIA';

  const [articles, setArticles] = useState<KbArticleSummary[]>([]);
  const [contacts, setContacts] = useState<KbContact[]>([]);
  const [selected, setSelected] = useState<KbArticleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [query, setQuery] = useState('');
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({
    '01_MEAL': true,
    '02_Infraestrutura': true,
    '03_Projetos': true,
    '04_Ministerial': true,
  });

  const [formMode, setFormMode] = useState<'none' | 'create' | 'edit'>('none');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<KbArticleDetail | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [fTitle, setFTitle] = useState('');
  const [fFolder, setFFolder] = useState('01_MEAL');
  const [fCategory, setFCategory] = useState('GOVERNANCA');
  const [fScope, setFScope] = useState<'MEAL_ALL' | 'PRESBITERIO_ONLY'>('MEAL_ALL');
  const [fPublished, setFPublished] = useState(true);
  const [fSortOrder, setFSortOrder] = useState('100');
  const [fNotice, setFNotice] = useState('');
  const [fBody, setFBody] = useState('');

  function load() {
    setError('');
    setLoading(true);
    Promise.all([
      apiRequest<{ articles: KbArticleSummary[] }>('/api/kb/articles'),
      apiRequest<{ contacts: KbContact[] }>('/api/kb/contacts'),
    ])
      .then(([a, c]) => {
        setArticles(a.articles);
        setContacts(c.contacts);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar acervo.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.folder_path.toLowerCase().includes(q) ||
        formatFolderLabel(a.folder_path).toLowerCase().includes(q)
    );
  }, [articles, query]);

  const { folderNames, byFolder, rootItems, allFolderSuggestions } = useMemo(() => {
    const map = new Map<string, KbArticleSummary[]>();
    const roots: KbArticleSummary[] = [];
    const suggestionSet = new Set<string>(['01_MEAL', '02_Infraestrutura', '03_Projetos', '04_Ministerial']);

    for (const a of articles) {
      if (a.folder_path) suggestionSet.add(a.folder_path);
    }

    for (const a of filtered) {
      const fp = (a.folder_path || '').trim();
      if (!fp) {
        roots.push(a);
      } else {
        const list = map.get(fp);
        if (list) list.push(a);
        else map.set(fp, [a]);
      }
    }

    return {
      folderNames: Array.from(map.keys()).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      byFolder: map,
      rootItems: roots,
      allFolderSuggestions: Array.from(suggestionSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    };
  }, [articles, filtered]);

  function toggleFolder(folder: string) {
    setOpenFolders((prev) => ({ ...prev, [folder]: !prev[folder] }));
  }

  async function openArticle(slug: string) {
    setError('');
    setFormMode('none');
    try {
      const res = await apiRequest<{ article: KbArticleDetail }>(`/api/kb/articles/${slug}`);
      setSelected(res.article);
      if (res.article.folder_path) {
        setOpenFolders((prev) => ({ ...prev, [res.article.folder_path]: true }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir a ficha.');
    }
  }

  function startCreate() {
    setFormMode('create');
    setFTitle('');
    setFFolder(selected?.folder_path || '01_MEAL');
    setFCategory('GOVERNANCA');
    setFScope('MEAL_ALL');
    setFPublished(true);
    setFSortOrder('100');
    setFNotice('');
    setFBody('');
  }

  function startEdit(item: KbArticleDetail) {
    setFormMode('edit');
    setFTitle(item.title);
    setFFolder(item.folder_path || '');
    setFCategory(item.category || 'GERAL');
    setFScope(item.access_scope);
    setFPublished(Number(item.is_published) === 1);
    setFSortOrder(String(item.sort_order ?? 100));
    setFNotice(item.notice || '');
    setFBody(item.body_markdown);
  }

  async function saveForm(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const payload = {
        title: fTitle,
        folder_path: fFolder.trim(),
        category: fCategory.trim() || 'GERAL',
        access_scope: fScope,
        is_published: fPublished ? 1 : 0,
        sort_order: Number(fSortOrder) || 100,
        notice: fNotice.trim(),
        body_markdown: fBody,
      };
      let targetSlug = selected?.slug || '';
      if (formMode === 'create') {
        const res = await apiRequest<{ slug: string }>('/api/kb/articles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        targetSlug = res.slug;
        setFeedback('Ficha criada no acervo.');
      } else if (selected) {
        await apiRequest(`/api/kb/articles/${selected.slug}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback('Ficha atualizada.');
      }
      setFormMode('none');
      load();
      if (targetSlug) {
        const detail = await apiRequest<{ article: KbArticleDetail }>(`/api/kb/articles/${targetSlug}`);
        setSelected(detail.article);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar ficha.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await apiRequest(`/api/kb/articles/${deleteTarget.slug}`, { method: 'DELETE' });
      setDeleteTarget(null);
      setSelected(null);
      setFormMode('none');
      setFeedback('Ficha removida do acervo.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao remover ficha.');
    } finally {
      setDeleting(false);
    }
  }

  function renderArticleRow(a: KbArticleSummary, indented: boolean) {
    const isSelected = selected?.slug === a.slug && formMode !== 'create';
    const flags: string[] = [];
    if (a.access_scope === 'PRESBITERIO_ONLY') flags.push('Restrita');
    if (Number(a.is_published) === 0) flags.push('Oculta');

    return (
      <button
        key={a.slug}
        type="button"
        onClick={() => openArticle(a.slug)}
        className={`w-full text-left flex items-start gap-2 rounded-lg py-2 pr-2.5 cursor-pointer transition-colors ${
          indented ? 'pl-7' : 'pl-2.5'
        } ${
          isSelected
            ? 'bg-primary text-white'
            : 'text-primary hover:bg-surface-container-low'
        }`}
      >
        <span className="mt-0.5">
          <FileIcon active={isSelected} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block type-meta font-medium leading-snug">{a.title}</span>
          {flags.length > 0 && (
            <span
              className={`block type-meta mt-0.5 ${
                isSelected ? 'text-accent-light' : 'text-neutral-dark'
              }`}
            >
              {flags.join(', ')}
            </span>
          )}
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Acervo Institucional"
        subtitle="Estrutura em pastas sincronizada de forma sanitizada com a cópia em I:\Meu Drive\01. MEAL\Acervo_Portal."
        action={
          canManage && formMode === 'none' ? (
            <button
              type="button"
              onClick={startCreate}
              className="min-h-[44px] w-full sm:w-auto px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
            >
              Nova ficha
            </button>
          ) : undefined
        }
      />

      <FeedbackBanner kind="error" message={error} onRetry={load} />
      <FeedbackBanner kind="success" message={feedback} onDismiss={() => setFeedback('')} />

      <div className="bg-primary text-white rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 border-secondary">
        <div>
          <h2 className="type-heading text-white!">Tesouraria e Prestação de Contas</h2>
          <p className="type-meta text-accent-light mt-0.5 max-w-[65ch]">
            A gestão financeira e os relatórios consolidados ficam exclusivamente no sistema dedicado da Tesouraria.
          </p>
        </div>
        <a
          href="https://tesouraria.icenvsp.com.br"
          target="_blank"
          rel="noreferrer"
          className="min-h-[44px] inline-flex items-center justify-center px-4 rounded-lg bg-secondary hover:bg-secondary-container text-white type-meta font-semibold transition-colors shrink-0"
        >
          Acessar tesouraria.icenvsp.com.br
        </a>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 items-start">
        {/* Navegador de pastas */}
        <aside
          aria-label="Árvore de pastas do acervo"
          className={`lg:col-span-4 sheet-surface p-3 space-y-3 ${
            selected || formMode !== 'none' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div>
            <label htmlFor="kb-search" className="sr-only">
              Buscar ficha no acervo
            </label>
            <input
              id="kb-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar ficha ou pasta..."
              className="field-input"
            />
          </div>

          {loading ? (
            <div className="py-8 type-meta text-neutral-dark text-center">Carregando pastas...</div>
          ) : filtered.length === 0 ? (
            <div className="py-8 type-meta text-neutral-dark text-center">
              Nenhuma ficha encontrada.
            </div>
          ) : (
            <nav className="space-y-1">
              {folderNames.map((folder) => {
                const items = byFolder.get(folder) || [];
                const isOpen = query.trim() !== '' || Boolean(openFolders[folder]);
                return (
                  <div key={folder} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleFolder(folder)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-2 px-2 py-2 rounded-lg text-primary hover:bg-surface-container-low cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ChevronIcon open={isOpen} />
                        <FolderIcon open={isOpen} />
                        <span className="type-meta font-semibold truncate">
                          {formatFolderLabel(folder)}
                        </span>
                      </span>
                      <span className="type-meta text-neutral-dark tabular-nums shrink-0">
                        {items.length}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="space-y-0.5 pb-1">
                        {items.map((item) => renderArticleRow(item, true))}
                      </div>
                    )}
                  </div>
                );
              })}

              {rootItems.length > 0 && (
                <div className="pt-2 mt-2 border-t border-surface-container-high space-y-0.5">
                  <div className="px-2 pb-1 type-meta font-medium text-neutral-dark">
                    Documentos gerais
                  </div>
                  {rootItems.map((item) => renderArticleRow(item, false))}
                </div>
              )}
            </nav>
          )}
        </aside>

        {/* Área de leitura / gestão */}
        <div
          className={`lg:col-span-8 sheet-surface p-4 md:p-6 ${
            selected || formMode !== 'none' ? 'block' : 'hidden lg:block'
          }`}
        >
          {formMode !== 'none' && canManage ? (
            <form onSubmit={saveForm} className="space-y-4">
              <div className="flex items-center justify-between border-b border-surface-container-high pb-3">
                <h2 className="type-heading">
                  {formMode === 'create' ? 'Nova ficha no acervo' : 'Editar ficha do acervo'}
                </h2>
                <button
                  type="button"
                  onClick={() => setFormMode('none')}
                  className="type-meta font-medium text-secondary hover:text-primary cursor-pointer"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label htmlFor="kb-f-title" className="block type-meta font-medium text-primary mb-1">
                    Título
                  </label>
                  <input
                    id="kb-f-title"
                    type="text"
                    required
                    value={fTitle}
                    onChange={(e) => setFTitle(e.target.value)}
                    className="field-input"
                  />
                </div>

                <div>
                  <label htmlFor="kb-f-folder" className="block type-meta font-medium text-primary mb-1">
                    Pasta (vazio = raiz)
                  </label>
                  <input
                    id="kb-f-folder"
                    type="text"
                    list="kb-folder-options"
                    placeholder="Ex.: 01_MEAL"
                    value={fFolder}
                    onChange={(e) => setFFolder(e.target.value)}
                    className="field-input"
                  />
                  <datalist id="kb-folder-options">
                    {allFolderSuggestions.map((fp) => (
                      <option key={fp} value={fp} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="kb-f-scope" className="block type-meta font-medium text-primary mb-1">
                    Visibilidade
                  </label>
                  <select
                    id="kb-f-scope"
                    value={fScope}
                    onChange={(e) => setFScope(e.target.value as 'MEAL_ALL' | 'PRESBITERIO_ONLY')}
                    className="field-input"
                  >
                    <option value="MEAL_ALL">Toda a MEAL</option>
                    <option value="PRESBITERIO_ONLY">Restrita (Secretaria / Presbitério)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="kb-f-order" className="block type-meta font-medium text-primary mb-1">
                    Ordem na pasta
                  </label>
                  <input
                    id="kb-f-order"
                    type="number"
                    min={0}
                    max={9999}
                    value={fSortOrder}
                    onChange={(e) => setFSortOrder(e.target.value)}
                    className="field-input tabular-nums"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 type-body text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fPublished}
                      onChange={(e) => setFPublished(e.target.checked)}
                      className="w-4 h-4 accent-primary"
                    />
                    Publicada (visível no acervo)
                  </label>
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="kb-f-notice" className="block type-meta font-medium text-primary mb-1">
                    Aviso contextual (opcional)
                  </label>
                  <input
                    id="kb-f-notice"
                    type="text"
                    value={fNotice}
                    onChange={(e) => setFNotice(e.target.value)}
                    placeholder="Ex.: Aguardando revisão da liderança."
                    className="field-input"
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="kb-f-body" className="block type-meta font-medium text-primary mb-1">
                    Conteúdo em Markdown
                  </label>
                  <textarea
                    id="kb-f-body"
                    rows={12}
                    value={fBody}
                    onChange={(e) => setFBody(e.target.value)}
                    className="field-input leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Salvar ficha'}
                </button>
                <button
                  type="button"
                  onClick={() => setFormMode('none')}
                  className="min-h-[44px] px-4 rounded-lg border border-outline-variant text-primary type-body font-medium hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="lg:hidden inline-flex items-center min-h-[40px] type-meta font-semibold text-secondary cursor-pointer"
                >
                  Voltar às pastas
                </button>
                <div className="type-meta text-neutral-dark">
                  Acervo
                  {selected.folder_path ? ` / ${formatFolderLabel(selected.folder_path)}` : ''}
                  {selected.access_scope === 'PRESBITERIO_ONLY' ? ' (Restrita)' : ''}
                  {Number(selected.is_published) === 0 ? ' (Oculta)' : ''}
                </div>
                {canManage && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(selected)}
                      className="min-h-[38px] px-3.5 rounded-lg border border-outline-variant text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selected)}
                      className="min-h-[38px] px-3.5 rounded-lg text-red-700 type-meta font-medium hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                )}
              </div>

              <div className="border-b border-surface-container-high pb-3">
                <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-primary">
                  {selected.title}
                </h2>
                {selected.notice && (
                  <div className="mt-2.5 type-meta bg-amber-50 border border-amber-200 text-amber-950 rounded-lg p-3 max-w-[65ch]">
                    {selected.notice}
                  </div>
                )}
              </div>

              <div className="type-body text-on-surface space-y-3">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: ({ children }) => <h3 className="type-heading mt-5 mb-2">{children}</h3>,
                    h2: ({ children }) => (
                      <h3 className="type-heading border-b border-surface-container-high pb-1 mt-5 mb-2">
                        {children}
                      </h3>
                    ),
                    h3: ({ children }) => (
                      <h4 className="type-body font-semibold text-primary mt-4 mb-1">{children}</h4>
                    ),
                    p: ({ children }) => (
                      <p className="type-body text-neutral-dark my-2 max-w-[65ch]">{children}</p>
                    ),
                    ul: ({ children }) => (
                      <ul className="type-body list-disc pl-5 space-y-1 my-2 text-neutral-dark max-w-[65ch]">
                        {children}
                      </ul>
                    ),
                    ol: ({ children }) => (
                      <ol className="type-body list-decimal pl-5 space-y-1 my-2 text-neutral-dark max-w-[65ch]">
                        {children}
                      </ol>
                    ),
                    li: ({ children }) => <li className="type-body">{children}</li>,
                    blockquote: ({ children }) => (
                      <blockquote className="border-l-4 border-secondary bg-surface-container-low px-4 py-2.5 type-body text-primary rounded-r-lg my-3 max-w-[65ch]">
                        {children}
                      </blockquote>
                    ),
                    hr: () => <hr className="my-4 border-surface-container-high" />,
                    code: ({ children }) => (
                      <code className="bg-surface-container text-primary px-1.5 py-0.5 rounded type-meta tabular-nums">
                        {children}
                      </code>
                    ),
                    a: ({ href, children }) => (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="text-secondary underline decoration-accent hover:text-primary"
                      >
                        {children}
                      </a>
                    ),
                    table: ({ children }) => (
                      <div className="overflow-x-auto my-3 border border-outline-variant rounded-xl">
                        <table className="w-full min-w-[480px] type-body text-left border-collapse">
                          {children}
                        </table>
                      </div>
                    ),
                    thead: ({ children }) => (
                      <thead className="bg-surface-container type-meta text-primary font-semibold">
                        {children}
                      </thead>
                    ),
                    tbody: ({ children }) => (
                      <tbody className="divide-y divide-surface-container-high">{children}</tbody>
                    ),
                    th: ({ children }) => (
                      <th className="px-3 py-2.5 font-semibold border-b border-outline-variant">
                        {children}
                      </th>
                    ),
                    td: ({ children }) => (
                      <td className="px-3 py-2.5 align-top text-neutral-dark">{children}</td>
                    ),
                  }}
                >
                  {selected.body_markdown}
                </ReactMarkdown>
              </div>
            </div>
          ) : (
            <div className="type-body text-neutral-dark py-16 text-center">
              Selecione uma pasta e uma ficha à esquerda para iniciar a leitura.
            </div>
          )}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="type-heading">Contatos e utilidades operacionais (sem senhas)</h2>

        <div className="md:hidden space-y-2.5">
          {contacts.map((c) => (
            <div key={c.id} className="sheet-surface p-4 space-y-1">
              <div className="type-body font-semibold text-primary">{c.provider}</div>
              <div className="type-meta text-neutral-dark">{c.scope}</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 type-meta">
                {c.reference_code && (
                  <span className="tabular-nums text-primary font-medium">
                    Ref.: {c.reference_code}
                  </span>
                )}
                {c.channel && <span className="text-secondary font-medium">{c.channel}</span>}
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block sheet-surface overflow-x-auto">
          <table className="w-full type-body text-left">
            <thead className="bg-surface-container type-meta text-primary border-b border-outline-variant">
              <tr>
                <th className="p-3.5 font-semibold">Fornecedor</th>
                <th className="p-3.5 font-semibold">Escopo</th>
                <th className="p-3.5 font-semibold">Referência</th>
                <th className="p-3.5 font-semibold">Canal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high">
              {contacts.map((c) => (
                <tr key={c.id} className="hover:bg-surface-container-low/60 transition-colors">
                  <td className="p-3.5 font-semibold text-primary">{c.provider}</td>
                  <td className="p-3.5 text-neutral-dark">{c.scope}</td>
                  <td className="p-3.5 tabular-nums type-meta text-primary">
                    {c.reference_code || '-'}
                  </td>
                  <td className="p-3.5 type-meta text-secondary font-medium">
                    {c.channel || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir ficha do acervo?"
        description={
          deleteTarget
            ? `A ficha "${deleteTarget.title}" será removida do catálogo do portal. A cópia no Drive e no main_vault não será apagada.`
            : ''
        }
        confirmLabel="Excluir ficha"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
