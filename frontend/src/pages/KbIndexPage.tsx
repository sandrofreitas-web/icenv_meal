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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">Acervo Institucional</h2>
          <p className="text-xs text-stone-500">
            Fichas somente leitura sincronizadas de forma unidirecional a partir da base documental da liderança.
          </p>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{error}</div>}

      {/* Cartão informativo fixo de Tesouraria (sem expor conteúdo/DRE) */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-amber-950">Tesouraria &amp; Prestação de Contas</div>
          <div className="text-xs text-amber-900">
            A gestão financeira e os relatórios consolidados ficam exclusivamente no sistema dedicado da Tesouraria.
          </div>
        </div>
        <a
          href="https://tesouraria.icenvsp.com.br"
          target="_blank"
          rel="noreferrer"
          className="px-3 py-1.5 rounded bg-amber-900 text-white text-xs font-medium"
        >
          Acessar tesouraria.icenvsp.com.br
        </a>
      </div>

      {/* Lista / Leitura das Fichas */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-1 space-y-2">
          {articles.map((a) => (
            <button
              key={a.slug}
              onClick={() => openArticle(a.slug)}
              className={`w-full text-left p-3 rounded-lg border cursor-pointer transition ${
                selected?.slug === a.slug
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white text-stone-900 border-stone-200 hover:bg-stone-50'
              }`}
            >
              <div className="text-sm font-medium">{a.title}</div>
              <div className={`text-[11px] mt-1 ${selected?.slug === a.slug ? 'text-stone-300' : 'text-stone-500'}`}>
                {a.category}
                {a.access_scope === 'PRESBITERIO_ONLY' ? ' · Restrita (Secretaria/Presbitério)' : ''}
              </div>
            </button>
          ))}
        </div>

        <div className="md:col-span-2 bg-white border border-stone-200 rounded-lg p-5">
          {selected ? (
            <div className="space-y-3">
              <div className="border-b border-stone-200 pb-2">
                <h3 className="text-base font-semibold">{selected.title}</h3>
                {selected.notice && (
                  <div className="mt-2 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded p-2">
                    {selected.notice}
                  </div>
                )}
              </div>
              <div className="text-sm leading-relaxed text-stone-800 space-y-3">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: ({ children }) => <h1 className="text-lg font-bold text-stone-900 mt-4 mb-2">{children}</h1>,
                    h2: ({ children }) => <h2 className="text-base font-semibold text-stone-900 border-b border-stone-200 pb-1 mt-5 mb-2">{children}</h2>,
                    h3: ({ children }) => <h3 className="text-sm font-semibold text-stone-900 mt-4 mb-1">{children}</h3>,
                    p: ({ children }) => <p className="leading-relaxed my-2">{children}</p>,
                    ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 my-2">{children}</ul>,
                    ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 my-2">{children}</ol>,
                    li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                    blockquote: ({ children }) => (
                      <blockquote className="border-l-4 border-stone-300 bg-stone-50 px-3 py-2 text-xs text-stone-700 rounded-r my-3">
                        {children}
                      </blockquote>
                    ),
                    hr: () => <hr className="my-4 border-stone-200" />,
                    code: ({ children }) => (
                      <code className="bg-stone-100 border border-stone-200 text-stone-900 px-1 py-0.5 rounded text-xs font-mono">
                        {children}
                      </code>
                    ),
                    a: ({ href, children }) => (
                      <a href={href} target="_blank" rel="noreferrer" className="text-stone-900 underline decoration-stone-400 hover:decoration-stone-900">
                        {children}
                      </a>
                    ),
                    table: ({ children }) => (
                      <div className="overflow-x-auto my-3 border border-stone-200 rounded-lg">
                        <table className="w-full text-sm text-left border-collapse">{children}</table>
                      </div>
                    ),
                    thead: ({ children }) => <thead className="bg-stone-100 text-xs text-stone-700 uppercase tracking-wide">{children}</thead>,
                    tbody: ({ children }) => <tbody className="divide-y divide-stone-100">{children}</tbody>,
                    th: ({ children }) => <th className="px-3 py-2 font-semibold border-b border-stone-200">{children}</th>,
                    td: ({ children }) => <td className="px-3 py-2 align-top">{children}</td>,
                  }}
                >
                  {selected.body_markdown}
                </ReactMarkdown>
              </div>
            </div>
          ) : (
            <div className="text-sm text-stone-500 py-10 text-center">
              Selecione uma ficha à esquerda para leitura.
            </div>
          )}
        </div>
      </div>

      {/* Cartão de Contatos & Utilidades (sem senhas e sem CPFs) */}
      <div className="space-y-2">
        <h3 className="text-base font-semibold">Contatos &amp; Utilidades (sem senhas)</h3>
        <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
              <tr>
                <th className="p-3">Fornecedor</th>
                <th className="p-3">Escopo</th>
                <th className="p-3">Referência</th>
                <th className="p-3">Canal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {contacts.map((c) => (
                <tr key={c.id}>
                  <td className="p-3 font-medium">{c.provider}</td>
                  <td className="p-3 text-stone-700">{c.scope}</td>
                  <td className="p-3 text-xs text-stone-600">{c.reference_code || '—'}</td>
                  <td className="p-3 text-xs text-stone-600">{c.channel || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
