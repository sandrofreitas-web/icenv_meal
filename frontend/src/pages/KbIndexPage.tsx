import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { apiRequest } from '../api/client';

interface KbArticleSummary {
  slug: string;
  category: string;
  title: string;
  notice: string | null;
  access_scope: 'MEAL_ALL' | 'PRESBITERIO_ONLY';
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

export default function KbIndexPage() {
  const [articles, setArticles] = useState<KbArticleSummary[]>([]);
  const [contacts, setContacts] = useState<KbContact[]>([]);
  const [selected, setSelected] = useState<KbArticleDetail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest<{ articles: KbArticleSummary[] }>('/api/kb/articles'),
      apiRequest<{ contacts: KbContact[] }>('/api/kb/contacts'),
    ])
      .then(([a, c]) => {
        setArticles(a.articles);
        setContacts(c.contacts);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar acervo.'));
  }, []);

  async function openArticle(slug: string) {
    setError('');
    try {
      const res = await apiRequest<{ article: KbArticleDetail }>(`/api/kb/articles/${slug}`);
      setSelected(res.article);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir a ficha.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl md:text-3xl font-bold text-primary leading-tight">
          Acervo Institucional
        </h2>
        <p className="text-[13px] text-neutral-dark mt-0.5">
          Fichas somente leitura sincronizadas de forma unidirecional a partir da base documental da liderança.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-sm">
          {error}
        </div>
      )}

      {/* Cartão informativo fixo de Tesouraria (somente link, sem expor conteúdo/DRE) */}
      <div className="bg-primary text-white rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 border-secondary ambient-shadow">
        <div>
          <div className="text-sm font-semibold">Tesouraria &amp; Prestação de Contas</div>
          <div className="text-[13px] text-accent mt-0.5">
            A gestão financeira e os relatórios consolidados ficam exclusivamente no sistema dedicado da Tesouraria.
          </div>
        </div>
        <a
          href="https://tesouraria.icenvsp.com.br"
          target="_blank"
          rel="noreferrer"
          className="min-h-[42px] inline-flex items-center justify-center px-4 rounded-lg bg-secondary hover:bg-secondary-container text-white text-[13px] font-semibold transition-colors shrink-0"
        >
          Acessar tesouraria.icenvsp.com.br
        </a>
      </div>

      {/* Lista / Leitura das Fichas (master-detail no mobile, split no desktop) */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className={`md:col-span-1 space-y-2 ${selected ? 'hidden md:block' : 'block'}`}>
          {articles.map((a) => {
            const isSelected = selected?.slug === a.slug;
            return (
              <button
                key={a.slug}
                onClick={() => openArticle(a.slug)}
                className={`w-full text-left p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-primary border-outline-variant hover:bg-surface-container-low'
                }`}
              >
                <div className="text-sm font-semibold leading-snug">{a.title}</div>
                <div className={`text-[13px] mt-1 ${isSelected ? 'text-accent' : 'text-neutral-dark'}`}>
                  {a.category}
                  {a.access_scope === 'PRESBITERIO_ONLY' ? ' (Restrita)' : ''}
                </div>
              </button>
            );
          })}
        </div>

        <div
          className={`md:col-span-2 bg-white border border-outline-variant rounded-xl p-4 md:p-6 ambient-shadow ${
            selected ? 'block' : 'hidden md:block'
          }`}
        >
          {selected ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="md:hidden inline-flex items-center gap-1 min-h-[38px] text-[13px] font-semibold text-secondary"
              >
                Voltar às fichas
              </button>
              <div className="border-b border-surface-container-high pb-3">
                <h3 className="font-display text-xl md:text-2xl font-bold text-primary leading-snug">
                  {selected.title}
                </h3>
                {selected.notice && (
                  <div className="mt-2.5 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-2.5">
                    {selected.notice}
                  </div>
                )}
              </div>
              <div className="text-sm leading-relaxed text-on-surface space-y-3">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: ({ children }) => (
                      <h1 className="font-display text-xl font-bold text-primary mt-5 mb-2">
                        {children}
                      </h1>
                    ),
                    h2: ({ children }) => (
                      <h2 className="text-base font-semibold text-primary border-b border-surface-container-high pb-1 mt-5 mb-2">
                        {children}
                      </h2>
                    ),
                    h3: ({ children }) => (
                      <h3 className="text-sm font-semibold text-primary mt-4 mb-1">{children}</h3>
                    ),
                    p: ({ children }) => <p className="leading-relaxed my-2 text-neutral-dark">{children}</p>,
                    ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 my-2 text-neutral-dark">{children}</ul>,
                    ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 my-2 text-neutral-dark">{children}</ol>,
                    li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                    blockquote: ({ children }) => (
                      <blockquote className="border-l-4 border-secondary bg-surface-container-low px-3.5 py-2.5 text-xs text-primary rounded-r-lg my-3">
                        {children}
                      </blockquote>
                    ),
                    hr: () => <hr className="my-4 border-surface-container-high" />,
                    code: ({ children }) => (
                      <code className="bg-surface-container text-primary px-1.5 py-0.5 rounded text-[13px] tabular-nums">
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
                        <table className="w-full min-w-[480px] text-sm text-left border-collapse">
                          {children}
                        </table>
                      </div>
                    ),
                    thead: ({ children }) => (
                      <thead className="bg-surface-container text-xs text-primary font-semibold">
                        {children}
                      </thead>
                    ),
                    tbody: ({ children }) => <tbody className="divide-y divide-surface-container-high">{children}</tbody>,
                    th: ({ children }) => (
                      <th className="px-3 py-2.5 font-semibold border-b border-outline-variant">
                        {children}
                      </th>
                    ),
                    td: ({ children }) => <td className="px-3 py-2.5 align-top text-neutral-dark">{children}</td>,
                  }}
                >
                  {selected.body_markdown}
                </ReactMarkdown>
              </div>
            </div>
          ) : (
            <div className="text-sm text-neutral-dark py-12 text-center">
              Selecione uma ficha à esquerda para leitura.
            </div>
          )}
        </div>
      </div>

      {/* Contatos & Utilidades (cards no mobile, tabela no desktop; sem senhas e sem CPFs) */}
      <div className="space-y-3">
        <h3 className="font-display text-xl font-bold text-primary">
          Contatos &amp; Utilidades (sem senhas)
        </h3>

        {/* Mobile: cards empilhados */}
        <div className="md:hidden space-y-2.5">
          {contacts.map((c) => (
            <div
              key={c.id}
              className="bg-white border border-outline-variant rounded-xl p-4 space-y-1.5 ambient-shadow"
            >
              <div className="text-sm font-semibold text-primary">{c.provider}</div>
              <div className="text-xs text-neutral-dark">{c.scope}</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[13px]">
                {c.reference_code && (
                  <span className="tabular-nums text-primary font-medium">
                    {c.reference_code}
                  </span>
                )}
                {c.channel && <span className="text-secondary font-medium">{c.channel}</span>}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop: tabela completa */}
        <div className="hidden md:block bg-white border border-outline-variant rounded-xl overflow-x-auto ambient-shadow">
          <table className="w-full text-sm text-left">
            <thead className="bg-surface-container text-xs text-primary border-b border-outline-variant">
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
                  <td className="p-3.5 tabular-nums text-[13px] text-primary">{c.reference_code || '—'}</td>
                  <td className="p-3.5 text-[13px] text-secondary font-medium">{c.channel || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
