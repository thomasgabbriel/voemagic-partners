# VoeMagic Partners V2

Estas instruções valem para todo o repositório. O sistema está em produção em [partners.voemagic.com](https://partners.voemagic.com). Comunique-se em português do Brasil. Preserve o visual da planilha, a responsividade e os fluxos existentes, salvo pedido explícito de alteração.

## Ao retomar o projeto

1. Confira a solicitação atual, `git status -sb`, os arquivos rastreados e os commits recentes. Preserve alterações locais e use uma branch de trabalho baseada na versão atual de `origin/main`.
2. Leia os componentes afetados e `.github/workflows/publicar.yml`. A aplicação publicada fica em `site/`. Em ambientes antigos podem existir protótipos fora dessa pasta. Evite incluí-los nos commits.
3. Este repositório é público. Mantenha fora dele credenciais, arquivos de ambiente, dados de clientes, backups, scripts SQL e código privado de funções do Supabase. Selecione os arquivos explicitamente e revise `git diff --cached` antes de enviar.
4. A publicação em produção exige aprovação explícita do responsável. Para alterações no site, entregue uma prévia para testes e aguarde a aprovação antes de integrar à `main`.

## Arquitetura e desenvolvimento

O site usa Next.js, React e TypeScript com exportação estática. Use Node.js 24 e npm. A partir da raiz, execute em um ambiente de desenvolvimento com a configuração de testes definida antes de iniciar o site.

```sh
cd site
npm ci
npm run dev
```

Para validar a compilação, encerre o servidor de desenvolvimento e execute os comandos abaixo em `site/`.

```sh
npm run build
test -s out/index.html
test -s out/_headers
test -d out/_next/static
```

O pacote atual não define `npm test`. Verifique os fluxos alterados no navegador em tela larga e celular. Informe o que testou e o que ficou sem validação.

| Arquivo em `site/` | Responsabilidade |
| --- | --- |
| `app/Access.tsx` | Login, sessão, criação de senha por convite e recuperação |
| `app/Dashboard.tsx` | Planilhas, filtros, leads, status e pagamentos diretos |
| `app/FinancialFields.tsx` | Valores, lucro e cálculo exibido da comissão |
| `app/Network.tsx` | Parceiros, convites, vínculos e bônus |
| `app/style.css` | Apresentação e adaptação a telas menores |
| `app/config.ts`, `public/_headers` | Configuração pública do Supabase e política de segurança do navegador |

## Dados e autenticação

**Uma prévia do site pode acessar o banco de produção.** O código tem valores públicos de produção como padrão. Para testes com gravação, use Supabase isolado ou respostas simuladas. Configure `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` antes da compilação e confira `connect-src` em `public/_headers`. Evite convites reais, alterações de cadastros e pagamentos durante os testes.

- O Supabase mantém Auth, Postgres e a Edge Function `convidar-parceiro`. A interface usa as RPCs `sheet`, `save_entry`, `delete_lead`, `network_data`, `network_action` e `manage_influencer`. Confira os contratos atuais antes de mudar os dados enviados.
- Preserve as verificações de identidade, perfil ativo, autorização no servidor e controle de revisões. Nunca exponha `service_role`, tokens ou senhas no navegador, no chat ou nos logs.
- O GitHub Actions publica só o site. Trate mudanças de banco e funções separadamente. Consulte a versão privada atual, prepare migrações incrementais com plano de recuperação e valide em ambiente isolado. Nunca recrie o banco de produção nem execute uma limpeza como parte de uma atualização.
- O domínio usa DNS na Hostinger e Cloudflare Pages. Preserve os registros de e-mail e DNS. Ao alterar autenticação, confira os redirecionamentos da raiz e de `/?definir=1` no Supabase, além do SMTP.

## Regras de negócio e testes de regressão

- Somente administrador ativo cadastra parceiros por convite. O parceiro define a senha pelo link recebido. Mantenha fechado o cadastro público. Uma indicação de outro influencer aguarda aprovação e não concede acesso.
- Exija nome e sobrenome do cliente. E-mail, observações e volta são opcionais. Desative a volta em viagens somente de ida. O influencer só edita ou exclui os próprios leads autorizados na etapa pendente. Preserve o tratamento de `editable` e do estado legado `Validada`.
- Exiba Pendentes em laranja, Cotação realizada em azul, Venda Confirmada em verde e Venda Perdida em vermelho. Preserve os estados financeiros internos. A venda exige cotação salva anteriormente.
- O administrador informa valores e percentuais. O influencer acompanha os resultados. Oculte o percentual antes da cotação preenchida. Formate moeda em reais e datas em dia/mês/ano.
- A comissão direta padrão é 15% e o bônus do indicador direto é 5%, ambos editáveis e calculados separadamente sobre o lucro positivo da venda. Com venda de R$ 10.000 e custo de R$ 8.000, confira R$ 300 de comissão e R$ 100 de bônus. Não calcule o bônus sobre a comissão do indicado.
- Aprovação e pagamento da comissão direta e do bônus são independentes. O sistema registra pagamentos já feitos. A referência PIX é opcional. Confira a data e os totais em aberto e pagos nos dois painéis.

## Prévia, publicação e recuperação

1. Confira o diff da branch e valide a compilação. O fluxo padrão da `main` não gera prévias para qualquer branch. A branch `validar-pages-vm` contém um fluxo específico de teste. Confira a versão e os filtros desse fluxo antes de reutilizá-lo. Evite mesclar o fluxo experimental na `main`.
2. Para prévia no projeto Pages `voemagic-partners-br`, confirme a branch de produção e use uma branch distinta no Wrangler. Verifique a URL da prévia e se o identificador da publicação de produção permaneceu igual. Compartilhe a prévia e os resultados com o responsável.
3. Após aprovação, integre apenas as mudanças revisadas. Um push em `main` que altere `site/**` ou `.github/workflows/publicar.yml` dispara a publicação. O acionamento manual do fluxo em `main` também publica em produção.
4. O fluxo usa os segredos do GitHub Actions `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`. Se faltarem, o fluxo atual pode terminar com sucesso e apenas emitir um aviso. Confirme a implantação no Pages, o commit e o carregamento do domínio oficial antes de anunciar a atualização.
5. Se houver regressão, identifique o último deploy funcional e proponha restaurá-lo no Pages ou reverter o commit pelo Git. Confirme a ação com o responsável. Restaurar o site não reverte alterações do banco.
