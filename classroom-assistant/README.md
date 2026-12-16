# DC Classroom Assistant — provas de conceito

Sem custos adicionais, sem API de IA, sem conta de serviço adicional. O diagnóstico inicial não grava áudio; a fase 1 é um teste manual e isolado. Ainda não é o MVP final.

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

## Próximo incremento para aulas reais (não implementado)
- Consentimento real no portal, vinculado à conta autenticada e à sessão específica, com versão do aviso, aceite/revogação e revogação fácil. Sem upload de áudio ou transcrições.
- O acesso à chamada segue o endereço externo atual; acesso direto sem identidade/autorização confirmadas não autoriza captura. Um link permanente e nome de exibição não comprovam identidade. Precisamos validar um vínculo seguro entre sessão autorizada e participante da conferência; se não houver vínculo confiável, manter sem transcrição.
- Aviso por aula e opção de revogar durante a chamada no portal. Interromper ao mudar participantes, perder a verificação ou a autorização. O docente não pode autorizar pelo aluno.
- Somente após validar esses requisitos, implementar Native Messaging e captura das trilhas, Whisper.cpp local, LanguageTool local, histórico SQLite e revisão/exportação TSV (Aluno, Tema, Highlight, Review, Vocabulary, Pronunciation, Homework).
- O Jitsi público segue sujeito às próprias condições; não acrescentar JaaS ou serviços pagos.

## Fase 1 — captura curta e transcrição (somente teste próprio)
A extensão 0.3.0 mantém o diagnóstico passivo de antes. Não há captura automática nem autorização real integrada ao portal.

1. Atualize a extensão apontando para a pasta edge-diagnostic da nova branch ZIP (remova a versão anterior, se estiver em outra pasta). Reabra a aba do Jitsi.
2. Crie uma sala nova e imprevisível: nome começando com `dc-classroom-selftest-`, seguido de pelo menos 8 letras/números aleatórios. Use apenas seu computador e seu próprio celular; não compartilhe o link com terceiros. Mantenha a reunião com acesso restrito e confirme que só seus dois dispositivos estão presentes.
3. Comece com os dois microfones ativos. Para reduzir eco, use o fone no computador e volume mínimo no celular, posicionando-os separados.
4. Na extensão, escolha Teste de áudio. Na aba da chamada, leia o aviso, marque a confirmação e clique Iniciar teste.
5. O teste dura 30 segundos, com instruções no painel. De 0 a 10 s, silencie o celular e fale no computador: "Yesterday I went to the supermarket." De 10 a 20 s, silencie o computador e reative o celular: "Last week I visited my sister." De 20 a 30 s, reative os dois microfones e permaneça em silêncio por alguns segundos. Não desconecte os dispositivos.
6. Baixe os dois WebM nos links do painel; ouça-os localmente para confirmar a separação. Nenhum conteúdo é enviado pelo assistente.
7. Na pasta local-test, execute TESTAR_TRANSCRICAO.cmd. Requer Python 3.10–3.12, com Tkinter. Na primeira vez baixa bibliotecas gratuitas e, mediante confirmação, o modelo Base (sem API de IA). Selecione primeiro teacher e depois student.
8. Envie somente o print do resultado, sem compartilhar áudio. Apague os dois arquivos baixados quando terminar. O painel mantém os dados em memória até cancelar/descartar ou fechar a aba; nenhum arquivo é salvo automaticamente.

A transcrição de teste usa faster-whisper 1.2.1 (CPU / INT8) para simplificar a validação inicial; o motor final ainda será avaliado, incluindo Whisper.cpp com Vulkan. A captura só é permitida em sala de teste, após confirmação manual; silenciar e reativar os microfones preserva os dois canais separados e os períodos de silêncio. Uma mudança inesperada de conexão, receptor remoto ou novo emissor invalida o teste. Este limite NÃO é uma autenticação do participante e não substitui o consentimento real. Não use com alunos.

## Fase 1B — teste de transcrição contínua (0.4.2)

Somente seus dois dispositivos, sala privada de autoteste; não utilizar com alunos. O consentimento real ainda não está integrado. Nenhum áudio ou texto é persistido.

1. Extraia o ZIP e substitua a extensão anterior em edge://extensions por classroom-assistant/edge-diagnostic. Recarregue a aba do Jitsi.
2. Execute local-test/TESTAR_AO_VIVO.cmd. Reutiliza o ambiente Python e modelo Base preparados no teste anterior. Não precisa baixar modelo novamente.
3. Copie o código da janela do aplicativo. Entre com seus próprios dispositivos em uma sala privada e imprevisível dc-classroom-selftest-... e ative ambos os microfones.
4. Na extensão, cole o código e clique Abrir teste ao vivo. Na própria aba leia, confirme e inicie. Observe o aplicativo no segundo monitor.
5. Fale alternadamente, silencie e reative os microfones. O texto deve surgir após a pausa natural (cerca de 0,9 s de silêncio, mais transporte e inferência). Encerre no painel ou aguarde 2 min. Para outro teste, feche e reabra o aplicativo e o painel.
6. Fechar a aba, alterar conexão de forma inesperada ou perder comunicação pode descartar o teste. Encerrar normalmente preserva a transcrição na janela até fechar. Não há histórico ainda.

Arquitetura provisória: duas trilhas WebRTC separadas, Web Audio PCM mono 16 kHz, pacotes de 16384 amostras (~1 s), extensão MV3 e transporte HTTP apenas para 127.0.0.1:8765 com código aleatório de uso único. O aplicativo não expõe servidor à rede externa; a chave não vai para o contexto da página. A ponte do autoteste não autentica identidade de participantes, e o contexto da página não é uma fronteira contra scripts da própria página. Não é autorização para uso real. O ScriptProcessor é provisório (API depreciada); futura versão deve usar AudioWorklet e transporte endurecido. O aplicativo reúne pacotes por falante, com pré-roll de 400 ms, detecção de pausa por energia, limite de 20 s e Silero VAD na inferência. Não altera a gramática da transcrição. A segmentação e o reconhecimento ainda precisam de validação real. Na abertura, selecione Whisper Small.en (download inicial gratuito de aproximadamente 485 MB) ou Base para comparar. Small.en é voltado ao inglês; futuramente avaliar modelo multilíngue para português. Não compartilhe código de conexão ou áudio.

Na versão 0.4.2, o aplicativo e a extensão verificam código e protocolo antes de abrir o painel de captura. Após atualizar a extensão, feche e reabra a aba Jitsi. Se falhar, consulte a mensagem detalhada na extensão e o CMD (sem divulgar o código).
