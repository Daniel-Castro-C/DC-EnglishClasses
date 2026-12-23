// ==========================================================
// CONFIGURAÇÃO DO EMAILJS
// (emailjs.com → Account → General / Email Services / Email Templates)
// ==========================================================
const EMAILJS_PUBLIC_KEY  = "kd2VU5GSBqEM8Yy9I";
const EMAILJS_SERVICE_ID  = "service_3d6bcqs";
const EMAILJS_TEMPLATE_ID = "template_haw3qj7";

(function(){
  if (window.emailjs) {
    emailjs.init(EMAILJS_PUBLIC_KEY);
  }
})();

// Use the published identity, never the teacher's local preview.
function portalEmailBrand(){
  const modern=window.PortalBrand?.state()?.active==='2027';
  return modern
    ? {color:'#1E3D2F',accent:'#557B64',background:'#F8F9F9',muted:'#5D6F66',logo:'icon-192-2027.png'}
    : {color:'#16213E',accent:'#5B93C4',background:'#EAF2FA',muted:'#64748b',logo:'icon-192.png'};
}

// Envia a notificação por e-mail para o destinatário.
// message: o texto que aparece no corpo do e-mail (variável {{message}} no template do EmailJS)
// subject: o assunto do e-mail (variável {{subject}} no template do EmailJS)
// attachmentHtml: bloco HTML opcional do botão de anexo (variável {{attachment_html}} no template)
async function sendLessonNotification(toEmail, toName, message, subject, attachmentHtml){
  if (!window.emailjs) {
    console.error('EmailJS não carregado.');
    return { ok: false };
  }
  try {
    const brand=portalEmailBrand();
    await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
      to_email: toEmail,
      to_name: toName || toEmail,
      message: message,
      subject: subject || 'Atualização no Portal — D.C English Classes',
      attachment_html: attachmentHtml || '',
      brand_color: brand.color,
      brand_accent: brand.accent,
      brand_background: brand.background,
      brand_muted: brand.muted,
      brand_logo_url: 'https://dc-english-classes.vercel.app/'+brand.logo
    });
    return { ok: true };
  } catch (err) {
    console.error('Erro ao enviar e-mail:', err);
    return { ok: false, err };
  }
}
