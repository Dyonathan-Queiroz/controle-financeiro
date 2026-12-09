# Finanças — Controle Financeiro Pessoal

App web para controle financeiro pessoal com login, usando conceitos de contabilidade:
previsto x realizado, regime de competência x caixa, plano de contas (categorias),
orçamento mensal e patrimônio líquido (ativos − passivos).

## Stack

| Camada    | Tecnologia |
|-----------|------------|
| Frontend  | React 18 + TypeScript + Vite, Tailwind CSS, TanStack Query, Recharts, lucide-react, sonner |
| Backend   | Python 3.12, FastAPI, SQLAlchemy 2, Pydantic 2 |
| Banco     | PostgreSQL 16 |
| Auth      | Senhas com bcrypt, JWT em cookie `httpOnly` + `SameSite=Strict` |
| Infra     | Docker Compose: `db`, `backend`, `frontend` (nginx servindo o build e fazendo proxy de `/api`) |

## Como rodar

1. Crie o `.env` a partir do exemplo (já existe um gerado com chaves aleatórias):
   ```powershell
   Copy-Item .env.example .env
   ```
   Troque `POSTGRES_PASSWORD` e `SECRET_KEY` por valores aleatórios.
2. Suba tudo:
   ```powershell
   docker compose up -d --build
   ```
3. Crie os usuários (o login é por **nome de usuário**; a senha é pedida no terminal):
   ```powershell
   docker compose exec backend python -m app.manage create-user fulano --name "Fulano"
   ```
   O mesmo comando redefine a senha de um usuário que já existe.
4. Acesse **http://localhost:8080** e entre com usuário e senha.

O cadastro público ("Cadastre-se") fica desativado por padrão. Para liberá-lo, defina `ALLOW_REGISTRATION=true`.

### Conta conjunta (família)

Usuários da mesma família veem e editam os mesmos dados: contas, categorias, lançamentos e orçamentos.
Cada lançamento guarda quem o criou ("por Fulana" na lista).

```powershell
# criar alguém já dentro da família de outro usuário
docker compose exec backend python -m app.manage create-user fulana --name "Fulana" --join fulano
# juntar dois usuários que já existem (categorias iguais são unidas; dados não se perdem)
docker compose exec backend python -m app.manage join-household fulana fulano
# ver usuários e famílias
docker compose exec backend python -m app.manage list-users
```

Documentação da API (Swagger): http://localhost:8080/api/docs

Parar: `docker compose down` · Apagar também os dados: `docker compose down -v`

## Funcionalidades

- **Login por usuário e senha**: cada usuário vê apenas os próprios dados. Todo usuário novo recebe categorias padrão e uma conta "Carteira".
- **Visão geral**: saldo em contas; receitas, despesas e resultado do mês (realizado e previsto); taxa de poupança;
  gráfico dos últimos 6 meses; despesas por categoria; contas a pagar/receber (incluindo atrasadas); patrimônio; uso do orçamento.
- **Lançamentos**: receita, despesa e transferência entre contas; status pago/pendente; parcelamento (gera N lançamentos
  mensais, com as parcelas futuras pendentes); filtros e busca; edição e exclusão (uma parcela ou todas).
- **Planejamento**: cadastro de despesas e receitas fixas (valor, dia do vencimento, categoria, conta) e lançamento
  em lote para o mês seguinte ou vários meses à frente, com valores editáveis, itens avulsos e proteção contra lançar
  a mesma fixa duas vezes no mês. Tudo entra como pendente.
- **Contas**: corrente, poupança, carteira, investimento, cartão de crédito. Saldo = saldo inicial + lançamentos efetivados. Contas podem ser arquivadas.
- **Orçamentos**: limite mensal por categoria de despesa, com barra de progresso e cópia do mês anterior.
- **Categorias**: plano de contas de receitas e despesas, com cores.
- Tema claro/escuro e layout responsivo (navegação inferior no celular).

## Conceitos aplicados

- **Competência x caixa**: a *data* do lançamento é a competência (em que mês ele conta). O campo *pago/recebido*
  define se já afetou o caixa. O saldo das contas considera só o que foi efetivado; os relatórios mensais mostram previsto e realizado.
- **Cartão de crédito** é uma conta: compras no cartão deixam o saldo negativo (passivo). Pagar a fatura é uma
  *transferência* da conta corrente para o cartão, não uma nova despesa, para não contar o gasto duas vezes.
- **Patrimônio líquido** = soma dos saldos positivos (ativos) − saldos negativos (passivos).

## Desenvolvimento sem Docker

```powershell
# backend (precisa de um Postgres rodando e das variáveis DATABASE_URL e SECRET_KEY)
cd backend; pip install -r requirements.txt; uvicorn app.main:app --reload
# frontend (o Vite faz proxy de /api para localhost:8000)
cd frontend; npm install; npm run dev
```

## Deploy no Render

O `Dockerfile` da raiz gera uma imagem única: o FastAPI serve a API e o frontend já compilado.
O banco é o PostgreSQL gerenciado do Render.

**Opção 1 — Blueprint (recomendado):** no Render, *New → Blueprint*, escolha este repositório.
O `render.yaml` cria o serviço web e o banco e gera o `SECRET_KEY` automaticamente.

**Opção 2 — manual:**
1. *New → PostgreSQL* e copie a *Internal Database URL*.
2. *New → Web Service* com este repositório, runtime **Docker** (Dockerfile na raiz).
3. Variáveis de ambiente: `DATABASE_URL` (URL do passo 1), `SECRET_KEY` (valor longo e aleatório), `COOKIE_SECURE=true`.
4. Health check path: `/api/health`.

**Criar usuários no banco do Render:** copie a *External Database URL* do banco no painel do Render e rode,
na sua máquina (a senha é pedida no terminal):
```powershell
docker build -t financas .
docker run --rm -it -e DATABASE_URL="<External Database URL>" -e SECRET_KEY=x financas python -m app.manage create-user fulano --name "Fulano"
```

> No plano gratuito do Render o serviço "dorme" sem uso (o primeiro acesso demora) e o
> PostgreSQL gratuito expira após um período: confira os limites atuais no site do Render.

## Produção

- Coloque o app atrás de HTTPS (ex.: Caddy, Traefik ou Nginx com Let's Encrypt) e defina `COOKIE_SECURE=true`.
- O esquema do banco é criado automaticamente na inicialização (`create_all`). Para evoluir o modelo com
  dados já existentes, adote migrações com Alembic.
- Backup: `docker compose exec db pg_dump -U financas financas > backup.sql`
