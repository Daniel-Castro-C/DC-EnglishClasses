// ==========================================================
// CONFIGURAÇÃO — cole aqui os dados do SEU projeto Supabase
// (Painel Supabase > Project Settings > API)
// ==========================================================
const SUPABASE_URL = "https://dgwbjgngewymzgedlzix.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRnd2JqZ25nZXd5bXpnZWRseml4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg3MjA0NDUsImV4cCI6MjEwNDI5NjQ0NX0.P2CzyJiYTRH13nuXOKQXl5F65Voq0XHSLC8kQdhvqGw";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Nome do bucket de armazenamento de arquivos (criado no passo do Storage)
const STORAGE_BUCKET = "materiais";
const AVATARS_BUCKET = "avatars";

// ---------- Funções auxiliares usadas nas páginas ----------

// Auth app_metadata is server-owned. The JWT also carries the restriction
// enforced by the database; the browser redirect is only the user experience.
function portalNeedsPasswordChange(user) {
  return user?.app_metadata?.portal_password_change_required === true;
}
function portalRedirectInitialPassword(user) {
  if (!portalNeedsPasswordChange(user)) return false;
  window.location.replace('atualizar-senha.html?primeiro=1');
  return true;
}

// Garante que existe uma sessão ativa; senão, manda de volta pro login
async function requireSession() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    window.location.href = "index.html";
    return null;
  }
  if (portalRedirectInitialPassword(session.user)) return null;
  return session;
}

// Busca o perfil (nome, e-mail, papel: admin ou student) do usuário logado
async function getMyProfile(userId) {
  const { data, error } = await sb
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  if (error) {
    console.error("Erro ao buscar perfil:", error);
    return null;
  }

  // Sincroniza o selo de novidade com o perfil autenticado, inclusive em outro dispositivo.
  if (typeof window !== 'undefined') window.__dcLessonTopicsSeen = !!data?.lesson_topics_seen_at;

  // Registra o acesso do aluno (mesmo quando a sessão já estava ativa),
  // no máximo uma vez a cada 30 minutos por aparelho.
  if (data && data.role === 'student' && typeof logActivity === 'function') {
    try {
      const key = 'last_access_log_' + data.id;
      const last = Number(localStorage.getItem(key) || 0);
      if (Date.now() - last > 30 * 60 * 1000) {
        localStorage.setItem(key, String(Date.now()));
        logActivity(data.id, 'login', null);
      }
    } catch (e) {}
  }

  return data;
}

async function signOutAndRedirect() {
  try { sessionStorage.removeItem('dc-portal-brand-preview'); } catch (_) {}
  if (typeof clearTeacherTestSession === 'function') clearTeacherTestSession();
  await sb.auth.signOut();
  window.location.href = "index.html";
}
