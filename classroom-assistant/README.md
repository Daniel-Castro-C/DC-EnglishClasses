# DC Classroom Assistant — fase 0 (diagnóstico)

Sem custos adicionais, sem API de IA, sem conta de serviço adicional. Esta fase não grava, transcreve, nem salva áudio; não é o MVP final.

## Testar consentimento (portal)
Na prévia da branch, entre como professor e acesse Aluno de Teste. Simule dia de aula, clique em Entrar na videochamada.
1. Autorize: o aviso confirma a simulação sem abrir uma chamada.
2. Repita: o aviso de preferência já autorizada deve aparecer.
3. Escolha Entrar sem transcrição: a preferência simulada é retirada.
4. Repita: volta ao pedido inicial. Cancelar não altera a preferência.
O idioma e tema seguem o portal. O estado vale somente durante a página de teste; nenhum registro no Supabase. Os links reais não foram alterados.

## Testar trilhas (Edge / Windows 11)
1. Baixe o código da branch (Code > Download ZIP) e extraia-o.
2. No Edge, abra edge://extensions; ative o modo de desenvolvedor.
3. Clique em Carregar sem compactação e selecione a pasta classroom-assistant/edge-diagnostic extraída.
4. Abra uma nova aba do Jitsi e faça uma chamada de teste com uma pessoa ciente do teste.
5. Na aba do Jitsi clique na extensão, depois Verificar trilhas.
6. Envie ao desenvolvedor um print da contagem. Repita com microfone silenciado, após reativar, e após desconectar.
7. Remova ou desative a extensão quando terminar.
O diagnóstico observa apenas metadados WebRTC (não captura som). O ideal é uma trilha local e uma remota; a identificação por participante ainda não está garantida. O Jitsi pode usar conexões simultâneas P2P/SFU; mais de uma trilha significa que a captura futura deve permanecer bloqueada até identificação inequívoca.

## Próximo incremento (não implementado)
- Consentimento real no portal, vinculado à conta autenticada e à sessão específica, com versão do aviso, aceite/revogação e revogação fácil. Sem upload de áudio ou transcrições.
- O acesso à chamada segue o endereço externo atual; acesso direto sem identidade/autorização confirmadas não autoriza captura. Um link permanente e nome de exibição não comprovam identidade. Precisamos validar um vínculo seguro entre sessão autorizada e participante da conferência; se não houver vínculo confiável, manter sem transcrição.
- Aviso por aula e opção de revogar durante a chamada no portal. Interromper ao mudar participantes, perder a verificação ou a autorização. O docente não pode autorizar pelo aluno.
- Somente após validar esses requisitos, implementar Native Messaging e captura das trilhas, Whisper.cpp local, LanguageTool local, histórico SQLite e revisão/exportação TSV (Aluno, Tema, Highlight, Review, Vocabulary, Pronunciation, Homework).
- O Jitsi público segue sujeito às próprias condições; não acrescentar JaaS ou serviços pagos.
