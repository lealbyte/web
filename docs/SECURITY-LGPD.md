# Segurança, privacidade e LGPD

O BabyCare trata dados pessoais e imagens de crianças. Privacidade e segurança são requisitos de lançamento.

## Requisitos mínimos
- Mapear dados coletados, finalidade, necessidade e base legal com assessoria apropriada.
- Considerar o melhor interesse da criança e as regras específicas da LGPD para crianças e adolescentes.
- Coletar apenas dados necessários; campos de saúde devem ser opcionais e restritos.
- Não usar dados reais de bebês em desenvolvimento, demos ou testes.
- RLS em todas as tabelas privadas.
- Isolamento de família verificado com testes negativos.
- Storage privado; nunca publicar imagens de crianças por URL pública.
- URLs assinadas curtas e autorização no servidor.
- Segredos fora do frontend, logs e Git.
- Registro de acessos/alterações relevantes sem armazenar conteúdo excessivo.
- Procedimentos de exportação, correção e exclusão conforme política validada.
- Política de retenção e descarte.
- Plano de resposta a incidentes.
- Política de privacidade e termos revisados antes do lançamento.

## Limites do produto
O aplicativo registra informações fornecidas pelos responsáveis. Não diagnostica, prescreve, recomenda dosagens nem substitui orientação pediátrica.

## Testes obrigatórios
- Usuário A não lê dados da família B.
- Babá removida não acessa novos dados.
- URL expirada não permite baixar foto.
- Usuário sem permissão não altera registros.
- Chaves administrativas não aparecem no bundle web/mobile.
