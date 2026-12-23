# Signature 2027 — e-mails e relatórios

## EmailJS
O portal envia as variáveis abaixo junto com as variáveis existentes. Elas refletem a identidade publicada, não a prévia local. O template remoto precisa ser atualizado no painel EmailJS; não foi alterado pelo GitHub.

| Variável | Uso |
| --- | --- |
| brand_color | Fundo do cabeçalho ou botão principal |
| brand_accent | Acentos |
| brand_background | Fundo externo |
| brand_muted | Texto secundário |
| brand_logo_url | Imagem PNG pública da marca |

Preserve os campos existentes to_email, to_name, subject, message e attachment_html, incluindo o tratamento HTML do anexo já utilizado. No editor HTML do template, substitua somente os valores fixos de cor e o endereço da imagem pelos respectivos placeholders {{brand_color}}, {{brand_accent}}, {{brand_background}}, {{brand_muted}}, {{brand_logo_url}}. Não altere destinatário, assunto, conteúdo, remetente ou regras de envio. Faça backup do template remoto antes de editar; aplique após o deploy da PR, para garantir que as variáveis estejam disponíveis. Teste com destinatário próprio e confirme entrega e anexo antes de usar com alunos. Não envie mensagens reais durante a validação automatizada.

## Supabase Auth
Conferir os templates ativos de autenticação (especialmente recuperação de senha). Preservar integralmente os placeholders de confirmação, links e variáveis do template atual; ajustar apenas marca e paleta. Esses templates são independentes do botão de identidade; coordenar com a ativação oficial. Não alterar configuração SMTP nem autenticação.

## Relatórios
A retrospectiva e seu PNG já acompanham a identidade; o PDF demonstrativo de correção textual usa a transformação de paleta Signature. PDFs históricos são preservados. O Performance Report nativo está na PR #85, separada, ainda não integrada. Não publicar nem aplicar a migração como efeito colateral desta troca de marca. Atualizar a branch, revisar a migração e testar acesso por aluno, publicação e impressão antes de qualquer integração.
