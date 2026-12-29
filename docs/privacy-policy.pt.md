<!-- Draft, not legal advice until a lawyer reviews it. `pnpm policy:check` lists the placeholders the owner fills before publishing. -->

# Política de privacidade do Nimbo

[English](https://aabv21.github.io/nimbo-privacy/) · [Español](https://aabv21.github.io/nimbo-privacy/es/) · Português

Versão 2026-12-27 · Última atualização 2026-12-27

<a id="summary"></a>
## Em resumo

O Nimbo é um diário de saúde com um acompanhante de IA opcional. Você escolhe o que acompanhar: enxaqueca, saúde do cérebro, o registro de cuidado, cuidar de alguém, ou mais de um. Para a enxaqueca, ele registra suas crises, seus remédios e seus check-ins diários, mostra tudo de volta para você e descreve padrões nesses registros. Para a saúde do cérebro, ele registra alguns hábitos diários e soma a sua semana. No registro de cuidado, as pessoas de confiança a quem você permite anotam os momentos difíceis que você passa, preenchem uma folha curta de cada dia e, com você, mantêm uma lista dos seus medicamentos e anotam se cada um foi dado, e você e elas veem o que se repete e um resumo de uma página para levar à consulta. Se você cuida de alguém, cuidar de alguém traz uma verificação semanal rápida de como você está, que só você vê. O Nimbo não é um dispositivo médico: não diagnostica, não trata nem previne nenhuma doença, e não substitui um profissional de saúde.

Esta página explica quais dados o Nimbo coleta, para quê, onde ficam guardados, quem os trata, por quanto tempo são mantidos e como você, titular dos dados, exerce seus direitos. Em resumo:

- O que você registra no Nimbo são dados pessoais sensíveis de saúde. O Nimbo só armazena isso com o seu consentimento específico e destacado.
- O acompanhante de IA é uma segunda escolha, separada. Sem ela, nada vai para um serviço de IA.
- Seus dados nunca são vendidos, nunca são usados para publicidade e nunca são analisados para terceiros. O Nimbo não tem anúncios, nem análise de uso, nem rastreamento.
- Você pode exportar seus dados ou excluir sua conta pelo app a qualquer momento, ou por e-mail.

Dúvidas vão para [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com).

<a id="controller"></a>
## Quem é o responsável

O controlador dos seus dados é Andres Buelvas, Colômbia, que desenvolve e opera o Nimbo. Contato: [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com).

O encarregado pelo tratamento de dados pessoais é Andres Buelvas, no mesmo endereço.

O Nimbo é oferecido nos países da América Latina listados na sua página da loja, incluindo o Brasil. Ele não é oferecido no Espaço Econômico Europeu, no Reino Unido nem na Suíça.

O Nimbo é para adultos. Antes de criar uma conta, você confirma que tem 18 anos ou mais. O Nimbo não coleta conscientemente dados de menores de 18 anos; se uma conta for de um menor, ela é excluída.

<a id="health-data-consent"></a>
## Seus dados de saúde e o seu consentimento

> **O que você registra no Nimbo são dados de saúde, ou seja, dados pessoais sensíveis.** Isso inclui suas crises, seus remédios e doses, seus check-ins (sono, estresse, água, cafeína, álcool, refeições, telas e menstruação), seus gatilhos e anotações, as respostas da configuração inicial sobre seus gatilhos e prioridades, as notas do Nimbo sobre você, os sinais calculados a partir dos seus registros, seus dias de hábitos (atividade física, tempo com outras pessoas, leitura ou aprendizado, álcool e tabaco), os momentos difíceis e as folhas do dia que as pessoas que você autoriza escrevem no seu registro de cuidado, a lista de medicamentos dele e se cada medicamento foi dado, suas respostas à verificação semanal se você cuida de alguém e, se você responder, se um parente próximo teve enxaqueca ou demência.
>
> **O Nimbo só os armazena com o seu consentimento específico e destacado**, que você dá na tela “Antes de começar” ao marcar “Concordo que o Nimbo armazene o que registro sobre a minha saúde (episódios, medicamentos, hábitos e check-ins) e o que as pessoas que eu autorizar escreverem no meu registro, que são dados de saúde, em servidores nos Estados Unidos, para me mostrar esses dados e encontrar padrões.” O Nimbo usa esses dados só para manter seu diário, mostrar o diário para você, calcular seus padrões e sinais, avisar sobre o uso excessivo de remédios e lembrar você do seu remédio preventivo.
>
> **O acompanhante de IA é um segundo consentimento, separado**, na tela “A IA do Nimbo e seus dados de saúde”. Sem ele, nenhum dado seu vai para um serviço de IA.
>
> **O que significa dizer não.** O Nimbo não consegue manter um diário sem armazená-lo, então sem o primeiro consentimento não há conta. Sem o segundo, o Nimbo continua sendo um registro completo, sem a aba Nimbo e sem o ditado.
>
> **Como revogar.** Desligue “Usar a IA do Nimbo” no Perfil para parar na hora todo tratamento por IA. Excluir sua conta revoga o primeiro consentimento e apaga seus dados.

Seus dados de saúde nunca são vendidos, nunca são usados para publicidade ou mineração de dados e nunca são compartilhados para obter vantagem econômica.

<a id="what-we-collect"></a>
## Quais dados o Nimbo coleta e para quê

O Nimbo coleta só o que cada função precisa. Para cada tipo de dado, o que é, como é coletado, para quê e se é obrigatório:

- **Sua conta.** Seu e-mail e uma senha, que o Supabase Auth guarda só como hash. Se você entrar com o Google, ou com a Apple em um iPhone, o Nimbo recebe o token de identidade que esse serviço emite para você, com o seu e-mail. Serve para você entrar. Obrigatório.
- **Suas configurações.** Seu idioma, fuso horário, aparência, movimento reduzido, o horário e a quantidade diária de avisos, se a tela bloqueada mostra detalhes, e suas respostas da configuração inicial (sua prioridade, os gatilhos que você já conhece e se registra a menstruação). Servem para o app funcionar no seu idioma e no seu horário, e para escolher o momento dos sinais. Você escolhe cada uma.
- **Sua região aproximada, só se você permitir.** Durante a configuração, e depois só quando você toca em “Usar minha região agora” no Perfil, o Nimbo pode ler sua localização uma vez, com a permissão “durante o uso do app”, e a guarda arredondada para uma casa decimal (uma célula de uns 11 km de lado). Ele nunca guarda sua posição exata, e no Android o app não consegue pedir a localização precisa. Serve só para o sinal de pressão atmosférica. Opcional. Você pode apagá-la no Perfil quando quiser, e se você deixar de acompanhar a enxaqueca, o Nimbo a apaga.
- **Suas crises.** Quando cada uma começou e terminou, a intensidade de 0 a 10, onde doeu, seus sintomas e gatilhos, o que você tentou, o que ajudou e o que não ajudou, suas anotações (até 2.000 caracteres), se você registrou tocando, por voz ou no chat, e quando respondeu a revisão do dia seguinte. Digitadas ou tocadas por você. Servem para seu diário, o Histórico, os padrões e o aviso de uso excessivo.
- **Seus remédios e doses.** O nome de cada remédio, se é agudo ou preventivo, sua forma e sua classe, o texto de dose que você escreve, o tempo mínimo entre doses, o horário e se você o arquivou; e de cada dose, a hora, a crise a que pertence e se ajudou. Servem para a tela Remédios, o aviso de uso excessivo, seus padrões e os lembretes do preventivo.
- **Seus check-ins diários.** A faixa e a qualidade do seu sono, seu nível de estresse, e se você bebeu pouca água, tomou cafeína a mais, bebeu álcool, pulou uma refeição, teve um dia de muitas telas ou começou a menstruar. Tocados por você. Servem para seu diário e os sinais.
- **O que você acompanha.** Se você acompanha enxaqueca, saúde do cérebro, o registro de cuidado, cuidar de alguém ou mais de um, e quando escolheu pela primeira vez. Serve para mostrar só as telas do que você acompanha. Obrigatório: você escolhe pelo menos uma.
- **Seus dias de hábitos, se você acompanha saúde do cérebro.** Para cada dia que você registra: os minutos de atividade física, se foi intensa, e se você viu ou falou com alguém, leu, aprendeu ou jogou algo, bebeu álcool ou fumou. Tocados por você. Servem só para mostrar o dia de volta e somar a sua semana. Nunca são enviados à IA, e o Nimbo não calcula com eles nenhuma pontuação, risco ou previsão.
- **Seu histórico familiar, só se você responder.** Se seu pai, sua mãe, um irmão ou uma irmã tiveram enxaqueca ou demência: sim, não ou “não sei”. Serve só para mostrar isso de volta, para colocar primeiro a parte familiar da página de evidência e para a sua exportação, pensada para o seu médico. Não muda nenhum número, padrão ou sinal, e nunca é enviado à IA. O Nimbo nunca pergunta sobre genes nem resultados de exames. Opcional, e você pode apagar.
- **Sinais.** Motivos curtos calculados pelo código do Nimbo a partir dos seus próprios registros e, se você informou sua região, da previsão de pressão: por exemplo uma crise longa, muitos dias com remédio em um mês ou uma noite curta. São motivos tirados dos seus registros, nunca previsões, riscos ou porcentagens.
- **O acompanhante de IA, só com o seu consentimento de IA.** O que ele recebe está descrito na próxima seção, [A IA do Nimbo](#ai). O servidor guarda só as notas curtas do Nimbo sobre você.
- **Sua voz, só com a IA ligada e só enquanto você segura o microfone.** Veja [A IA do Nimbo](#ai). O Nimbo nunca grava nem guarda áudio.
- **Avisos, só se você permitir.** O token de notificações do seu celular (o endereço para onde os serviços de notificação entregam), o tipo de celular (iPhone ou Android), quando foi registrado pela última vez e uma impressão digital de um código aleatório criado no seu celular, para que só esse celular possa registrar ou remover o token. Se outra conta já tiver o token do seu celular, o Nimbo confirma que seu celular o recebe com um código de uso único enviado como notificação silenciosa; para essa verificação, o servidor guarda o token, sua conta e impressões digitais do código por até 2 horas. Para confirmar a entrega, o servidor guarda o número do recibo e o token de cada aviso por 2 dias.
- **Pessoas de confiança, só se você convidar alguém.** Você pode deixar que uma pessoa que você escolhe veja seu registro e, se você acompanha o registro de cuidado, que também escreva nele. O Nimbo guarda como você a chama, o nome com que ela vê você, o que ela pode fazer (só ver, ou ver e anotar no seu registro de cuidado), uma impressão do código de uso único até ele ser usado, quando você a convidou, quando ela aceitou e quando olhou pela última vez, e uma linha para cada dia em que olhou. Ela vê um resumo: suas crises (quando, quanto duraram e a intensidade), seus remédios pelo nome com em quantos dias deste mês você tomou cada um, seus check-ins das últimas duas semanas (sono e estresse), seus dias de hábitos desta semana (movimento, tempo com pessoas, leitura ou aprendizado) os momentos difíceis do seu registro de cuidado com o que se repete neles, as folhas do dia dele, e a lista de medicamentos dele com a dose que estiver escrita ali e se cada medicamento foi dado, com o resumo de cuidado contado a partir dessas três coisas, e só do que você acompanha. Ela nunca vê suas anotações, a dose que você escreveu em remédios, seus gatilhos, álcool ou tabaco, seu fuso horário, sua conversa com a IA, as notas do Nimbo sobre você, sua região, seu e-mail nem quem são as suas outras pessoas de confiança. O consentimento de cada lado fica guardado com a versão do seu texto: a primeira (2026-12-11) cobre ver seu registro; a segunda (2026-12-12) acrescenta o registro de cuidado e, se você escolher, escrever nele; a terceira (2026-12-27) acrescenta a folha do dia do registro de cuidado, a lista de medicamentos dele com a dose que estiver escrita ali e se cada medicamento foi dado. Uma pessoa que você convidou com um texto anterior vê e anota só o que aquele texto cobria até você confirmar o texto novo para ela, e uma pessoa que anota aceita o texto novo antes da primeira folha do dia ou da primeira anotação sobre os seus medicamentos. No Perfil você muda quando quiser o que ela pode fazer ou remove o acesso, e a mudança vale na hora. Compartilhar é uma escolha sua; não é um documento legal e não dá a ninguém autoridade sobre suas decisões.
- **Seu registro de cuidado, só se você o acompanha.** Os momentos difíceis que as pessoas a quem você permite escrever anotam no seu registro: o dia e a parte do dia (nunca um horário), o que aconteceu, o quanto afetou você e, se elas acrescentarem, o que veio logo antes, o que ajudou, quanto durou e uma nota curta de até 280 caracteres. A nota é texto livre sobre você, escrito por outra pessoa; o app pede que ela anote só o que viu e não cite o nome de outras pessoas. O Nimbo também guarda o nome que você deu à pessoa que escreveu cada momento. Você vê todos os momentos e pode apagar qualquer um; uma pessoa de confiança vê os mesmos momentos sem os nomes das outras, e pode apagar os que ela escreveu enquanto tiver acesso. O Nimbo conta o que se repete (por exemplo, “Tarde: 9 de 20”), nunca uma causa, um risco ou uma porcentagem, e nada é enviado à IA. Se uma pessoa sai, você remove o acesso dela ou ela exclui a conta, o que ela escreveu continua no seu registro com o nome que você deu, sem nenhum vínculo com ela. Uma pessoa pode anotar no máximo 30 momentos por dia.
- **A folha do dia do seu registro de cuidado.** Uma folha para cada dia, preenchida pelas pessoas a quem você permite escrever: como você dormiu na noite anterior, se comeu e se tomou líquidos (cada uma com uma de três respostas), se houve sinais de dor, se você caiu e, nesse caso, se bateu a cabeça. Todas as respostas são opcionais e não há texto livre. Uma pessoa preenche ou corrige só o seu dia de hoje e os seis anteriores. A folha é um trabalho compartilhado: outra pessoa que pode escrever pode corrigi-la, e o Nimbo guarda o nome que você deu à pessoa que a salvou por último. Você vê todas as folhas com esse nome e pode apagar qualquer uma, seja qual for a data. Uma pessoa de confiança cujo acesso cobre a folha do dia vê as respostas e nunca quem as preencheu, e uma que pode escrever pode apagar uma folha desses sete dias. Se uma pessoa responder que você bateu a cabeça, o app mostra a ela quando buscar ajuda urgente; não avisa mais ninguém. Nada é calculado a partir de uma folha, a não ser as contagens do resumo de cuidado (abaixo), e nada é enviado à IA. Se uma pessoa sai, você remove o acesso dela ou ela exclui a conta, as folhas que ela preencheu continuam no seu registro com o nome que você deu, sem nenhum vínculo com ela. Uma pessoa pode salvar uma folha no máximo 200 vezes por dia.
- **A lista de medicamentos do seu registro de cuidado.** Uma lista dos seus medicamentos, mantida por você e pelas pessoas a quem você permite escrever: de cada um o nome, a dose como está na receita se alguém a escrever, desde que mês você o toma e, se ele foi retirado da lista, o dia em que foi retirado. O nome e a dose são texto livre curto, de até 60 caracteres cada. O Nimbo também guarda o nome que você deu à pessoa que salvou cada medicamento por último. Uma pessoa que pode escrever também responde, para um medicamento da lista, um dia e uma parte do dia (nunca um horário), se ele foi dado, não foi dado ou você não quis. Há uma resposta para cada caso, uma posterior a substitui, e o Nimbo guarda o nome que você deu à pessoa que respondeu por último. Uma pessoa responde ou corrige só o seu dia de hoje e os seis anteriores. A lista e as respostas são um trabalho compartilhado: você e qualquer pessoa que pode escrever podem alterar ou retirar um medicamento da lista, e outra pessoa que pode escrever pode corrigir uma resposta. Retirar um medicamento o tira da lista e o mantém com o que foi respondido sobre ele. Só você apaga um medicamento da lista, e tudo o que foi respondido sobre ele é apagado junto. Você vê todas as respostas com esse nome e pode apagar qualquer uma, seja qual for a data, e uma pessoa que pode escrever pode apagar uma desses sete dias. Uma pessoa de confiança cujo acesso cobre a folha do dia vê a lista e as respostas, e nunca quem as salvou. A lista é um registro do que foi escrito: o Nimbo não define horários nem envia lembretes a partir dela, e nunca diz o que dar nem quanto. Nada é calculado a partir dela, a não ser as contagens do resumo de cuidado (abaixo), ela não avisa ninguém e nada é enviado à IA. Se uma pessoa sai, você remove o acesso dela ou ela exclui a conta, os medicamentos que ela salvou e as respostas que ela deu continuam no seu registro com o nome que você deu, sem nenhum vínculo com ela. A lista comporta até 30 medicamentos por vez, sem contar os retirados, e o seu registro mantém até 200 no total com os retirados. Salvar um medicamento ou uma resposta conta dentro dos mesmos 200 salvamentos por dia de uma folha do dia.
- **O resumo de cuidado.** Uma página com contagens do que foi anotado no seu registro de cuidado nos últimos 30 ou 90 dias: quantos momentos difíceis houve, de que tipos, em que partes do dia, o que veio logo antes e o que foi anotado que ajudou, e quantos afetaram muito você; quantos dias têm folha do dia e quantas vezes cada resposta foi dada; e, para cada medicamento que esteve na lista nesses dias, quantas vezes ele foi dado, não foi dado ou você não quis. Ele tem só contagens: nenhuma porcentagem, nenhuma causa, nenhuma nota nem o nome de quem anotou cada coisa, e diz que não é um diagnóstico. Quem conta é o seu celular, com os registros que acabou de ler; os servidores do Nimbo não guardam nenhum resumo. Você o vê no seu registro de cuidado, e uma pessoa de confiança cujo acesso cobre a folha do dia vê a mesma página na tela dela, onde ele não fica guardado e de onde o app não deixa compartilhar, salvar nem imprimir. Você pode compartilhá-lo como arquivo PDF: o arquivo é feito no seu celular só quando você escolhe compartilhar, não leva o seu nome, vai só para onde você o enviar e o Nimbo nunca o recebe. Ele fica no armazenamento temporário do app no seu celular: em um iPhone, até a tela de compartilhamento fechar, e em um celular Android, até você abrir o resumo de novo, sair da conta ou excluir sua conta. Nada dele é enviado à IA.
- **Sua verificação semanal, só se você acompanha cuidar de alguém.** Uma vez por semana, quatro respostas sobre a sua própria semana, não sobre a pessoa de quem você cuida: se você dormiu mal, ficou sem tempo para si, se sentiu sobrecarregado ou sobrecarregada, ou deixou de lado a sua própria saúde, cada uma “Não”, “Às vezes” ou “Muitas vezes”. Você mesmo toca as respostas. Servem só para mostrar a semana de volta para você; o Nimbo não calcula com elas nenhuma pontuação, nível ou previsão e nunca as envia à IA. Ninguém mais as vê: nem a pessoa de quem você cuida, nem as pessoas com quem você compartilha seu registro, nem ninguém cujo registro você ajuda a manter. Ficam guardadas no seu celular e no servidor como seus outros registros, entram na sua exportação e são apagadas quando você exclui sua conta. A página de pessoas que podem ajudar abre no seu navegador um site externo, um diretório internacional de associações, e o Nimbo não envia nada a ele.
- **Registros compartilhados com você, só se você aceitar um código.** Se alguém convidar você, o Nimbo guarda que você aceitou e os dias em que olhou, que essa pessoa vê. O registro dela é mostrado enquanto você está conectado e nunca fica guardado no seu celular. O resumo de cuidado do registro dela é mostrado só na sua tela: o app não dá a você nenhum arquivo dele. São dados dela: não copie nem mostre a ninguém sem que ela peça. Se ela deixar você escrever no registro de cuidado dela, o que você anota passa a fazer parte do registro dela: não fica guardado no seu celular, nem como rascunho, continua no registro dela mesmo que você saia ou exclua sua conta, e não entra na sua própria exportação. A folha do dia e a lista de medicamentos são um trabalho compartilhado: outra pessoa com acesso pode corrigir o que você preencheu, alterar ou retirar um medicamento que você salvou e corrigir o que você respondeu sobre um.
- **Contagens de uso.** Quantas mensagens ao acompanhante, verificações de segurança, mensagens ditadas e exportações de dados você usou por dia, quantos códigos de convite errados você digitou, e quantos momentos você anotou no registro de cuidado de outra pessoa e quantas vezes salvou uma folha do dia, um medicamento da lista ou uma resposta sobre um em um registro de cuidado, o seu ou o de outra pessoa (uma só contagem para os três), para aplicar os limites diários.
- **Registros de consentimento.** Qual versão desta política, do texto da IA e de cada texto de compartilhamento você aceitou, recusou ou retirou, quando e em qual idioma, para comprovar o seu consentimento, como a lei exige.
- **Status premium.** Se você tem acesso premium, por uma compra ou uma concessão do controlador, e até quando.
- **A verificação de que você é uma pessoa.** Quando você cria uma conta, entra com senha ou pede um código por e-mail, o Cloudflare Turnstile verifica se o pedido vem de uma pessoa e não de um programa. Normalmente você não vê nada; às vezes ele pede para tocar em uma caixa. A Cloudflare recebe seu endereço IP e detalhes técnicos do componente de navegador do seu celular. Nunca recebe seu e-mail, sua senha nem nada do que você registra. O Nimbo não guarda nada disso. É obrigatória para esses passos; entrar com Google ou Apple não a usa.

O próprio celular agenda os lembretes do seu remédio preventivo. Um lembrete mostra “Você tem uma nota do Nimbo”, a menos que você ative os detalhes na tela bloqueada, e nada dele chega a um servidor.

O que o Nimbo não coleta: sua localização exata, seus contatos, suas fotos, identificadores de publicidade nem nenhum dado por ferramentas de análise ou rastreamento. O Nimbo não tem anúncios, nem análise de uso, nem rastreamento, e nunca vende seus dados.

### Hipóteses legais

O Nimbo trata seus dados com base nestas hipóteses legais da LGPD:

- **Seu consentimento específico e destacado** (art. 11, I): seus dados de saúde e o armazenamento deles nos Estados Unidos e, separadamente, o acompanhante de IA e a transferência internacional, e cada pessoa de confiança que você convida para ver seu registro ou escrever nele.
- **Seu consentimento** (art. 7º, I): sua região aproximada e os avisos.
- **Execução de contrato, ou seja, prestar o serviço que você pede** (art. 7º, V): sua conta, o login e os e-mails da conta, suas configurações e seu status premium.
- **Legítimo interesse em um serviço seguro** (art. 7º, IX): as verificações de posse do token, os recibos de avisos, as contagens de uso, os registros de segurança do login e a verificação de que você é uma pessoa.
- **Cumprimento de obrigação legal** (art. 7º, II, e art. 8º, §2º): os registros de consentimento, que comprovam o seu consentimento.

<a id="ai"></a>
## A IA do Nimbo

O acompanhante de IA só funciona se você disser sim na tela “A IA do Nimbo e seus dados de saúde”, e você pode desligá-lo no Perfil quando quiser. Desligado, nada vai para um serviço de IA. Se este texto mudar, a IA fica desligada no seu celular até você ler a nova versão e responder de novo.

Quando você envia uma mensagem, seu celular envia ao servidor do Nimbo os turnos recentes da conversa (até 12 mensagens curtas), o idioma do app, sua data local e seu fuso horário, e se você digitou ou ditou. Para responder, o servidor pode ler dados dos seus registros (datas, intensidade, sintomas, gatilhos, remédios, seus padrões e sinais) e as notas do Nimbo sobre você. Ele envia esses dados a dois serviços, a partir do servidor, nunca direto do seu celular:

- **Anthropic.** O Claude escreve as respostas. Quando a TypeSafe não está disponível, o Claude também faz a verificação de segurança.
- **TypeSafe.** O Jev verifica suas mensagens recentes e o rascunho da resposta em busca de sinais de alerta e conselhos inseguros, junto com os dados dos seus registros em que a resposta se baseou.

Esses serviços nunca recebem seu nome, seu e-mail, o id da sua conta, sua localização nem os ids dos seus registros.

A conversa fica salva só no seu celular, que guarda as últimas 200 mensagens. O servidor guarda só as notas curtas do Nimbo, as que você vê em Perfil → “O que sei sobre você”, onde pode apagar qualquer uma. Essas notas ficam se você desligar a IA, e você pode apagá-las lá.

As palavras de sinal de alerta também são verificadas no seu celular, em todos os idiomas e com a IA desligada. Se uma coincidir, o Nimbo mostra como pedir ajuda urgente e não envia nada.

O ditado usa o reconhecedor de voz do seu próprio celular. Em um iPhone, ele funciona inteiramente no celular. No Android, ele funciona no celular quando o pacote off-line do idioma está instalado; se não, o reconhecedor padrão do celular, em geral o do Google, pode receber o áudio para transcrevê-lo sob os próprios termos. Só as palavras resultantes chegam ao Nimbo. As respostas faladas usam as vozes do seu próprio celular.

A Anthropic e a TypeSafe tratam esses dados nos Estados Unidos. Veja [Transferências internacionais](#transfers).

<a id="where-it-is-kept"></a>
## Onde seus dados ficam guardados

Sua conta e seus registros ficam em um projeto do Supabase nos Estados Unidos (Norte da Virgínia). Cada linha pertence à sua conta, e as regras de segurança do banco de dados deixam só a sua conta, com a sessão iniciada, ler essa linha. O app se comunica com o servidor por conexões criptografadas, e o provedor de hospedagem criptografa os dados guardados.

Seu celular guarda uma cópia do seu diário para o Nimbo funcionar off-line, as mudanças ainda não enviadas, a conversa com o acompanhante e pequenos caches. Um resumo de cuidado que você compartilha como PDF é um arquivo no armazenamento temporário do app no seu celular, e nunca é enviado ao servidor. Os backups do Android dos dados do Nimbo estão desativados.

O Nimbo não guarda cópias de segurança próprias, além das do provedor de hospedagem.

<a id="processors"></a>
## Quem trata seus dados

Estes serviços tratam dados em nome do Nimbo, cada um só para a finalidade indicada e sob termos que exigem que eles os protejam. O Nimbo chama os serviços de IA e o serviço de clima a partir do servidor, nunca do seu celular.

| Destinatário | O que recebe | Para quê | Onde | Por quanto tempo guarda |
|---|---|---|---|---|
| Supabase | Tudo o que fica guardado no servidor | Hospedagem: o banco de dados, o login e as funções do servidor | Estados Unidos | Até você apagar os dados ou excluir sua conta |
| Anthropic (Claude) | Com a IA ligada: os turnos da conversa, dados dos seus registros, as notas do Nimbo, o idioma, sua data local e seu fuso horário (como diferença em relação ao UTC); o texto da verificação de segurança quando a TypeSafe não está disponível | Escrever as respostas do acompanhante; a verificação de segurança de reserva | Estados Unidos | A Anthropic apaga entradas e saídas em até 30 dias; o conteúdo sinalizado pelos seus sistemas de segurança pode ser mantido por até 2 anos. Ela não treina seus modelos com esses dados |
| TypeSafe (Jev) | Com a IA ligada: suas mensagens recentes, o rascunho da resposta, os dados dos seus registros em que ele se baseou (como datas, intensidades, nomes de medicamentos e o texto da dose) e o contexto de sinais de alerta | Verificar a segurança de mensagens e respostas | Estados Unidos | A TypeSafe mantém as entradas pelo tempo razoavelmente necessário para prestar o serviço. Ela não treina seus modelos com esses dados |
| Open-Meteo | Só a célula de uma casa decimal da sua região, a partir do servidor do Nimbo, nunca algo que identifique você | A previsão de pressão atmosférica | Suíça | Os registros do servidor web por 90 dias |
| Expo (notificações) | Com os avisos ligados: o token do seu celular e o título de cada aviso, mais a tela que ele abre; o título é “Você tem uma nota do Nimbo”, a menos que você ative os detalhes na tela bloqueada, que acrescentam o texto do sinal; e, para confirmar que um celular recebe o token, um código de uso único em uma notificação silenciosa | Entregar os avisos e a verificação do token | Estados Unidos | Pelo tempo razoavelmente necessário; os recibos de entrega por 1 dia |
| Google (Firebase Cloud Messaging) e Apple (serviço de notificações) | O mesmo aviso, a partir da Expo | Entregar o aviso a um celular Android ou a um iPhone | Estados Unidos | Conforme os próprios termos |
| Google (reconhecedor de voz, Android) | O áudio enquanto você segura o microfone, quando falta o pacote off-line do idioma | Transformar sua voz em texto | Servidores do Google | Conforme os termos do Google |
| Google e Apple (login) | Sua identidade de login, se você os usar | Fazer seu login | Estados Unidos | Conforme os próprios termos |
| Cloudflare (Turnstile) | Quando você cria uma conta, entra com senha ou pede um código: seu endereço IP e sinais técnicos do componente de navegador do seu celular, como o agente de usuário. Nunca seu e-mail, sua senha nem seus registros | Verificar se quem faz o pedido é uma pessoa e não um programa | A rede da Cloudflare, presente em muitos países | Conforme o [adendo de privacidade do Turnstile](https://www.cloudflare.com/turnstile-privacy-policy/) da Cloudflare. A Cloudflare afirma que não usa esses sinais para identificar, traçar perfil ou direcionar ninguém, e que também os usa para melhorar sua detecção de bots |
| Brevo | Seu e-mail e o código de confirmação ou de redefinição | Enviar os e-mails da sua conta | Onde os termos dele indicarem | Os registros de envio por {{EMAIL_LOG_RETENTION}} |

Quando você corrige ou apaga dados, o Nimbo pede aos destinatários que guardam uma cópia que façam o mesmo, a menos que isso seja impossível. Sem venda, sem anúncios, sem análise de uso: ninguém mais recebe seus dados.

<a id="transfers"></a>
## Transferências internacionais

Sua conta e seus registros ficam nos Estados Unidos, ou seja, fora do Brasil. Estes serviços tratam dados no exterior:

- **Estados Unidos:** Supabase (tudo o que fica guardado no servidor), Anthropic e TypeSafe (com a IA ligada), Expo e os serviços de notificação do Google e da Apple (com os avisos ligados), e o reconhecedor de voz do Google (ditado no Android sem o pacote off-line).
- **Suíça:** Open-Meteo, que recebe só uma célula de uns 11 km de lado e nada que identifique você.
- **A rede da Cloudflare:** a verificação de que você é uma pessoa roda em servidores da Cloudflare, que podem estar no seu país ou em outro.
- O provedor de e-mail trata seu e-mail onde os termos dele indicarem.

Você consente com essas transferências de forma específica e destacada, sabendo que são internacionais: na tela “Antes de começar” (seus registros ficam “em servidores nos Estados Unidos”), na tela da IA (“A Anthropic e a TypeSafe processam esses dados nos Estados Unidos”) e na etapa dos avisos. Quando um provedor oferece garantias contratuais, elas também se aplicam; peça uma cópia por e-mail quando existir.

<a id="retention"></a>
## Por quanto tempo seus dados são mantidos

O Nimbo mantém cada tipo de dado só pelo tempo que a finalidade exige:

- **Seus registros, notas, configurações e status premium:** até você apagá-los, onde o app permite (crises, doses e notas do Nimbo), ou excluir sua conta. Sua conta fica até você excluí-la.
- **O token de notificações do seu celular:** até você sair da conta nesse celular, o token mudar, a Expo informar que o celular não o aceita mais ou você excluir sua conta.
- **Registros de consentimento:** enquanto sua conta existir, para comprovar o seu consentimento.
- **Pessoas de confiança:** enquanto durar o acesso. Depois que você o remove, a pessoa sai ou um convite vence, a linha fica guardada por 90 dias e depois é apagada; o mesmo vale para cada dia em que ela olhou.
- **Momentos difíceis do seu registro de cuidado:** até você apagá-los ou excluir sua conta. Um momento que uma pessoa de confiança escreveu continua quando o acesso dela termina ou ela exclui a conta, sem o vínculo com ela.
- **Folhas do dia do seu registro de cuidado:** até você apagá-las ou excluir sua conta, ou até uma pessoa que pode escrever apagar uma de hoje ou dos seis dias anteriores. Uma folha que uma pessoa de confiança preencheu continua quando o acesso dela termina ou ela exclui a conta, sem o vínculo com ela.
- **A lista de medicamentos do seu registro de cuidado e o que foi respondido sobre ela:** um medicamento, retirado ou não, até você apagá-lo ou excluir sua conta; uma resposta, até você apagá-la ou excluir sua conta, até uma pessoa que pode escrever apagar uma de hoje ou dos seis dias anteriores, ou até o medicamento dela ser apagado. O que uma pessoa de confiança salvou continua quando o acesso dela termina ou ela exclui a conta, sem o vínculo com ela.
- **Um resumo de cuidado compartilhado como PDF:** só no seu celular, no armazenamento temporário do app: em um iPhone, até a tela de compartilhamento fechar, e em um celular Android, até você abrir o resumo de novo, sair da conta ou excluir sua conta. O Nimbo não guarda nenhuma cópia; a cópia que você enviou fica com quem a recebeu.
- **Sinais:** 30 dias. Só o último aviso de período tranquilo enviado é mantido por mais tempo, para não ser enviado duas vezes.
- **Previsões de pressão:** 2 dias. Elas ficam guardadas por célula de região e não estão ligadas a você.
- **Recibos de avisos:** 2 dias.
- **Verificações de posse do token:** até 2 horas.
- **Contagens de uso:** 30 dias.
- **As cópias no seu celular:** até você sair da conta, excluir a conta ou desinstalar o app. As mudanças ainda não enviadas quando você sai ficam no celular até você entrar de novo e elas serem enviadas. A conversa fica limitada às últimas 200 mensagens.
- **Registros de segurança do login** (o registro de logins do provedor, com o endereço IP): {{AUTH_LOG_RETENTION}}.

Cada destinatário guarda o que recebe conforme a tabela de [Quem trata seus dados](#processors). Backups: veja [Onde seus dados ficam guardados](#where-it-is-kept).

<a id="your-rights"></a>
## Seus direitos de titular e como exercê-los

Como titular dos dados, você tem direito a:

- **Confirmação e acesso:** saber se o Nimbo trata seus dados e receber uma cópia.
- **Correção:** corrigir dados incompletos, inexatos ou desatualizados.
- **Anonimização, bloqueio ou eliminação** de dados desnecessários, excessivos ou tratados em desconformidade com a LGPD.
- **Portabilidade:** receber seus dados em um arquivo estruturado que você pode levar para outro lugar.
- **Eliminação** dos dados tratados com o seu consentimento.
- **Informação** sobre quem recebe seus dados.
- **Informação** sobre o que acontece se você não der um consentimento.
- **Revogação** do seu consentimento a qualquer momento.

No app:

- Edite qualquer crise, remédio, check-in ou dia de hábitos, e a verificação semanal desta semana; apague uma crise ou uma dose (para corrigir uma dose, apague e registre de novo); arquive um remédio. Para apagar por completo seus remédios, check-ins, dias de hábitos e verificações semanais, exclua sua conta ou escreva para o Nimbo.
- Veja e apague as notas do Nimbo em Perfil → “O que sei sobre você”.
- Ligue ou desligue a IA no Perfil.
- Veja quem pode ver seu registro, o que cada pessoa pode fazer e quando olhou pela última vez, mude isso e remova o acesso em Perfil → “Pessoas de confiança”. No mesmo lugar você pode deixar de ver um registro compartilhado com você.
- Veja e apague qualquer folha do dia, momento difícil ou resposta sobre um medicamento do seu registro de cuidado, e adicione, altere, retire ou apague qualquer medicamento da lista dele, com tudo o que foi respondido sobre ele, e veja o resumo de cuidado e compartilhe-o como PDF (Hoje → o cartão do registro de cuidado). Como pessoa de confiança, apague os momentos que você escreveu enquanto tiver acesso e, enquanto puder escrever, uma folha do dia ou uma resposta sobre um medicamento de hoje ou dos seis dias anteriores.
- **Exportar meus dados** (Perfil → “Seus dados”) gera um arquivo JSON com os registros que o servidor guarda: o e-mail da sua conta, quando ela foi criada, seu último login e seus métodos de login, suas configurações (incluindo sua região aproximada, o que você acompanha e suas respostas sobre histórico familiar), crises, remédios, doses, check-ins, dias de hábitos, verificações semanais, as notas do Nimbo, sinais, registros de consentimento, status premium, contagens de uso, suas pessoas de confiança pelo nome que você deu com os dias em que olharam, os momentos difíceis do seu registro de cuidado pelo nome que você deu a quem escreveu cada um e as folhas do dia dele, a lista de medicamentos dele e o que foi respondido sobre cada medicamento pelo nome que você deu a quem salvou cada item por último, os registros compartilhados com você pelo nome que o dono escolheu, e seus celulares registrados (tipo de celular e último registro; nunca o token de notificações). A conversa não entra: ela fica só no seu celular.
- **Excluir minha conta** (Perfil → “Seus dados”): veja [Excluir sua conta](#delete-your-account).

Por e-mail, escreva para [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com) a partir do endereço da sua conta, para o Nimbo confirmar que é você. Os pedidos são gratuitos e respondidos em até 15 dias. Por exemplo, escreva para remover sua região aproximada, que o app não mostra depois da configuração.

**Tratamento automatizado.** As respostas do acompanhante e as regras dos sinais descrevem seus próprios registros. Elas nunca tomam uma decisão sobre você. Você pode pedir por e-mail uma explicação de como surgiu uma resposta ou um sinal, ou uma revisão humana.

**Reclamações.** Se você achar que seus dados estão sendo mal tratados, pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD) ou à autoridade de proteção de dados do seu país. Você também pode escrever antes para o Nimbo, que vai tentar resolver o problema.

<a id="delete-your-account"></a>
## Excluir sua conta

**No app:** Perfil → “Seus dados” → “Excluir minha conta”, e depois confirme. Se você entrou há mais de 10 minutos, o Nimbo primeiro pede que você confirme que é você, com sua senha ou um código enviado ao seu e-mail (com uma conta Google, entrando de novo). O Nimbo exclui na hora sua conta e cada linha que pertence a ela no servidor. Depois, apaga a cópia do seu celular (o diário, a fila de mudanças, a conversa, os caches, os lembretes e qualquer arquivo exportado) e encerra sua sessão. Se você usou Iniciar sessão com a Apple, também pode remover o Nimbo nos ajustes do seu ID Apple.

**Sem o app:** escreva para [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com) a partir do endereço da sua conta e peça a exclusão. Sua conta e seus dados são excluídos em até 15 dias, e você recebe uma resposta quando estiver feito.

O que fica depois: o que cada destinatário recebeu, até terminar a própria retenção ([Quem trata seus dados](#processors)); os backups, conforme [Onde seus dados ficam guardados](#where-it-is-kept); os registros de segurança do login, conforme [Por quanto tempo seus dados são mantidos](#retention); e os momentos que você escreveu, as folhas do dia que você preencheu, os medicamentos que você salvou e as respostas que você deu sobre eles no registro de cuidado de outra pessoa, que fazem parte do registro dela e continuam lá sem o vínculo com você.

<a id="security"></a>
## Segurança

O Nimbo protege seus dados com estas medidas:

- Conexões criptografadas entre o app e o servidor.
- Regras do banco de dados que deixam só a sua conta, com a sessão iniciada, ler suas linhas, e funções do servidor que verificam quem está chamando.
- Criptografia dos dados guardados pelo provedor de hospedagem.
- Nenhum texto de saúde nos registros do servidor, e só o neutro “Você tem uma nota do Nimbo” na tela bloqueada, a menos que você escolha os detalhes.
- As chaves da IA ficam no servidor; o celular nunca as tem.

Se um incidente de segurança puder causar risco ou dano relevante a você, o Nimbo comunica a ANPD e as pessoas afetadas.

<a id="not-medical-advice"></a>
## Não é orientação médica

O Nimbo não é um dispositivo médico. Ele registra e descreve o que você anota; nunca diz o que tomar nem quanto, e não diagnostica. Se você escrever ou falar um sinal de alerta, ele mostra como pedir ajuda urgente e o número de emergência do seu país. Sempre fale com um profissional de saúde antes de uma decisão médica.

<a id="changes"></a>
## Mudanças nesta política

Cada nova versão tem uma nova data no topo desta página. Se uma mudança afetar o que o Nimbo coleta, para quê, quem recebe, para onde vai ou quem é o controlador, o app mostra que os termos mudaram e pede o seu consentimento de novo antes de você continuar. Uma mudança no texto da IA desliga a IA no seu celular até você responder de novo.

A versão 2026-12-27 é uma mudança desse tipo: acrescenta a folha do dia do registro de cuidado, a lista de medicamentos dele e se cada medicamento foi dado, então muda o que o Nimbo coleta e o que recebe uma pessoa que você convida. Ela também descreve o resumo de cuidado, que é contado a partir desses registros e não coleta nada novo. O app pede a cada conta que aceite os termos de novo, e cada consentimento de compartilhamento tem um texto novo da mesma data. O texto da IA continua na versão 2026-12-01.

As versões anteriores, quando houver, ficam publicadas em https://aabv21.github.io/nimbo-privacy/history/.

<a id="contact"></a>
## Contato

Para dúvidas e pedidos, escreva para [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com). O controlador e o encarregado estão indicados em [Quem é o responsável](#controller).
