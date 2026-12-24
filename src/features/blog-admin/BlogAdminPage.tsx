import { useEffect, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { MAIN_SITE_URL } from '@/spacetimedb/config';
import { ExternalLink } from '@/common/components/ExternalLink';
import { useFeedbackToast } from '@/common/components/ui/Toast';

const BlogAdminPage = (_props: RoutableProps) => {
    const { data, can, acquireDomain, updateBlogStatus, deleteBlogPost, deleteBlogComment } = useBackoffice();
    const [tab, setTab] = useState<'posts' | 'comments'>('posts');
    const [statusFilter, setStatusFilter] = useState<string>('all');

    useEffect(() => {
        if (tab !== 'comments' || !acquireDomain) return;
        return acquireDomain('blogComments');
    }, [tab, acquireDomain]);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Blog actualizado',
        errorTitle: 'Error en Blog',
    });

    const canEditAny = can(PERMISSIONS.BLOG_EDIT_ANY_POST);
    const canDeleteAny = can(PERMISSIONS.BLOG_DELETE_ANY_POST);
    const canModerateComments = can(PERMISSIONS.BLOG_DELETE_COMMENTS);
    const canWrite = can(PERMISSIONS.BLOG_WRITE_POST);

    const filteredPosts = data.blogPosts.filter((p) =>
        statusFilter === 'all' ? true : p.status === statusFilter
    );

    const handleStatus = async (postId: bigint, status: 'draft' | 'published' | 'archived') => {
        setError(null);
        setFeedback(null);
        try {
            await updateBlogStatus(postId, status);
            setFeedback(`Estado actualizado a "${status}".`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const handleDeletePost = async (postId: bigint, title: string) => {
        setError(null);
        setFeedback(null);
        try {
            await deleteBlogPost(postId);
            setFeedback(`Artículo "${title}" eliminado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const handleDeleteComment = async (commentId: bigint) => {
        setError(null);
        setFeedback(null);
        try {
            await deleteBlogComment(commentId);
            setFeedback(`Comentario #${commentId.toString()} eliminado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    return (
        <div className="space-y-6">
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-black text-white">Blog y Moderación</h1>
                    <p className="text-sm text-base-content/70 mt-1">
                        Publica, archiva o modera artículos y comentarios de la comunidad.
                    </p>
                </div>
                {canWrite && (
                    <ExternalLink
                        href={`${MAIN_SITE_URL}/blog/new`}
                        className="btn btn-primary btn-sm rounded-xl font-bold"
                    >
                        + Abrir editor de nuevo artículo
                    </ExternalLink>
                )}
            </header>

            {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
            {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

            <div className="flex gap-2">
                <button
                    type="button"
                    onClick={() => setTab('posts')}
                    className={`btn btn-sm rounded-xl ${tab === 'posts' ? 'btn-primary' : 'btn-ghost'}`}
                >
                    Artículos ({data.blogPosts.length})
                </button>
                <button
                    type="button"
                    onClick={() => setTab('comments')}
                    className={`btn btn-sm rounded-xl ${tab === 'comments' ? 'btn-primary' : 'btn-ghost'}`}
                >
                    Comentarios{data.blogComments.length > 0 ? ` (${data.blogComments.length})` : ''}
                </button>
            </div>

            {tab === 'posts' ? (
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-4">
                    <div className="flex flex-wrap gap-2">
                        {['all', 'published', 'draft', 'archived'].map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={`btn btn-xs rounded-lg ${statusFilter === st ? 'btn-primary' : 'btn-outline border-surface-700'}`}
                            >
                                {st === 'all' ? 'Todos' : st}
                            </button>
                        ))}
                    </div>

                    <div className="overflow-x-auto">
                        <table className="table table-sm">
                            <thead>
                                <tr>
                                    <th>Título / Slug</th>
                                    <th>Categoría</th>
                                    <th>Estado</th>
                                    <th className="text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredPosts.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="text-center text-xs text-base-content/50 py-8">
                                            No hay artículos en este filtro.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredPosts.map((post) => (
                                        <tr key={post.id}>
                                            <td>
                                                <div className="font-bold text-white">{post.title}</div>
                                                <div className="text-[11px] font-mono text-base-content/50">/{post.slug}</div>
                                            </td>
                                            <td><span className="badge badge-xs badge-ghost">{post.category}</span></td>
                                            <td>
                                                {canEditAny ? (
                                                    <select
                                                        value={post.status}
                                                        onChange={(e) =>
                                                            handleStatus(
                                                                post.idBigInt,
                                                                (e.target as HTMLSelectElement).value as 'draft' | 'published' | 'archived'
                                                            )
                                                        }
                                                        className="select select-bordered select-xs bg-base-300"
                                                    >
                                                        <option value="draft">draft</option>
                                                        <option value="published">published</option>
                                                        <option value="archived">archived</option>
                                                    </select>
                                                ) : (
                                                    <span className="badge badge-xs badge-outline">{post.status}</span>
                                                )}
                                            </td>
                                            <td className="text-right space-x-1">
                                                <ExternalLink
                                                    href={`${MAIN_SITE_URL}/blog/edit/${post.slug}`}
                                                    className="btn btn-ghost btn-xs"
                                                >
                                                    Editar
                                                </ExternalLink>
                                                {canDeleteAny && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeletePost(post.idBigInt, post.title)}
                                                        className="btn btn-ghost btn-xs text-error"
                                                    >
                                                        Eliminar
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            ) : (
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-3">
                    {data.blogComments.length === 0 ? (
                        <p className="text-xs text-base-content/50 text-center py-8">
                            No hay comentarios registrados.
                        </p>
                    ) : (
                        data.blogComments.map((c) => (
                            <div
                                key={c.id}
                                className="flex items-start justify-between gap-4 rounded-xl border border-surface-700 bg-base-300/35 p-3"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="text-[11px] font-mono text-base-content/50">
                                        Post #{c.postId} · Autor {c.authorId.slice(0, 12)}…
                                    </div>
                                    <p className="text-xs text-base-content/90 break-words">{c.bodyMd}</p>
                                </div>
                                {canModerateComments && (
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteComment(c.idBigInt)}
                                        className="btn btn-ghost btn-xs text-error flex-shrink-0"
                                    >
                                        Eliminar
                                    </button>
                                )}
                            </div>
                        ))
                    )}
                </section>
            )}
        </div>
    );
};

export default BlogAdminPage;
