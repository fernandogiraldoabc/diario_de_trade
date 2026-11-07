---
name: Comparativo semanal
description: Definições do usuário para a comparação semanal entre aluno e tutor.
---

A referência diária do tutor (potencial financeiro e quantidades de swings e scalps) é igual para todos os alunos. O risco por trade da semana é definido pelo próprio aluno.

**Why:** o usuário escolheu explicitamente “Igual para todos” para a referência e “O próprio aluno” para definir o risco semanal.

**How to apply:** manter os dados de referência compartilhados e o risco semanal individual ao desenvolver o comparativo. Não presumir referências por tutor ou por aluno.

O resultado financeiro deve usar o campo “Resultado Total”, não o líquido, reaproveitando o print que o aluno já envia em Meu Caminho.

**Why:** o usuário solicitou reaproveitar esse envio e destacou o total no cabeçalho do relatório de exemplo.

**How to apply:** não exigir outro upload do mesmo relatório para alimentar o comparativo.

O reconhecimento do relatório é local, sem integração de IA paga. Deve preservar o contraste original da imagem ao ampliar o cabeçalho.

**Why:** o exemplo real é um print escuro com valores verdes; a inversão forçada de cores eliminou o texto na leitura, enquanto ampliar a imagem original funcionou. Leitura local evita enviar relatórios financeiros a outro serviço.

**How to apply:** ao mudar o reconhecimento, validar o exemplo original e preservar a confirmação humana antes de gravar resultados.

O texto bruto do OCR pode separar o rótulo “Resultado Total” do seu valor e inserir outros indicadores entre eles, mesmo quando a imagem está nítida.

**Why:** os relatórios reais com várias colunas geram blocos fora da ordem visual; interpretar apenas o texto concatenado falha ou pode associar o valor errado.

**How to apply:** reconstruir linhas pelas coordenadas das palavras, ordenar horizontalmente e nunca buscar o valor em outra linha. Manter testes com colunas fora de ordem e resultados negativos.

Prints sem data podem ser usados após o aluno confirmar explicitamente que pertencem exclusivamente ao dia selecionado. Antes de novos envios, avisar que a data deve estar visível.

**Why:** o usuário confirmou que seus prints podem não incluir a data e pediu esse fluxo, em vez de bloquear a leitura.

**How to apply:** não confundir ausência de data com uma data reconhecida incompatível; relatórios de outro dia ou de vários dias continuam bloqueados.
