---
name: Persistência e autenticação
description: Evitar sobrescrever datas salvas enquanto a autenticação ainda está carregando.
---

Preferências locais por usuário devem ser restauradas somente após a identidade estar disponível, com reinicialização quando a conta muda.

**Why:** a autenticação pode estar disponível no controle de acesso, mas ainda estar carregando no hook da página. Inicializar a data como anônimo e depois gravá-la na chave do usuário sobrescreve a data persistida ao recarregar.

**How to apply:** separar a espera pela identidade do conteúdo que inicializa e persiste as preferências; montar esse conteúdo com chave por usuário. Não depender apenas de proteção de rota para garantir que todo hook de autenticação já esteja hidratado.
