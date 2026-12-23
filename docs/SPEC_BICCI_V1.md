# SPEC_BICCI_V1 — Especificação Oficial do Aplicativo **Bicci**

> **Projeto:** Bicci (App de Mesada & Educação Financeira Familiar)
> **Pasta Raiz:** `C:\Users\Kelson PC\AI Projects\bicci`
> **Referência do Nome:** *Giovanni di Bicci de' Medici*, fundador do Banco Médici (domínio público; sem uso de termos restritos como "Banco"/"Bank").
> **Versão da Spec:** 1.0 (Planejamento Aprovado)

---

## 1. Visão do Produto

O **Bicci** é um aplicativo **PWA Mobile-First** (instalável na tela inicial de Android e iOS sem custo de loja) com experiência de **conta bancária familiar**, onde bonificações, penalidades, combos, resgates e adiantamentos funcionam como movimentações de extrato em tempo real.

Ele opera com **dois módulos distintos** sincronizados na nuvem:
- **Módulo Pais (Pai e Mãe):** gestão completa de perfis, regras da conta, atalhos/combos configuráveis, lançamentos, aprovação total/parcial/recusa com motivo, fechamento de ciclo e relatórios. Protegido por PIN de 4 dígitos (e biometria opcional).
- **Módulo Filhos:** acompanhamento do saldo, totais (`+` / `-`), extrato, solicitação de bonificações (com foto/nota opcional), retorno de pedidos aprovados/parciais/recusados, cofrinho com metas/rendimento, desafios e **Avatar Bicci** (mentor educativo exclusivo do módulo infantil).

---

## 2. Arquitetura e Stack (Custo R\$ 0/mês)

| Camada | Tecnologia | Motivo |
|---|---|---|
| **Frontend (PWA)** | React + Vite + TypeScript + Tailwind CSS | Leve, rápido, instalável no celular (`vite-plugin-pwa`), temas via CSS Variables |
| **Backend & Banco** | Supabase (PostgreSQL + Auth + Storage + Realtime) | Free Tier generoso, Row Level Security (RLS) nativo por família, sincronização instantânea entre celulares |
| **Notificações Push** | Web Push API (Service Worker + Supabase Edge Function) | Alertas nativos no celular sem app nativo pago |
| **Hospedagem** | Vercel ou Cloudflare Pages (Free Tier) | Deploy automático via Git, HTTPS nativo obrigatório para PWA |
| **Testes (0-LLM)** | Vitest (regras de saldo, combos, fechamento, RLS) | Validação determinística do motor financeiro |

---

## 3. Funcionalidades Aprovadas (Escopo Completo)

### 3.1. Núcleo Bancário & Regras Configuráveis (por filho)
- **Saldo visível apenas na aba `🏠 Início`** (demais abas usam cabeçalho compacto).
- **Totais do ciclo sempre visíveis no `🏠 Início`** em ambos os módulos: Total de Bonificações (`+`), Total de Penalidades (`-`) e Cofrinho.
- **Modo de Saldo configurável na aba `⚙️ Gestão`:**
  - *Saldo Cheio (Desconto):* inicia o ciclo com a mesada base e soma bônus / debita penalidades.
  - *Acumulativo (Do Zero):* inicia em R\$ 0,00 e constrói o saldo ao longo do ciclo.
- **Ciclo configurável:** Semanal, Quinzenal ou Mensal + dia de fechamento.
- **Travas de Governança:** permitir ou bloquear saldo negativo (trava em R\$ 0,00 vs. dívida para o próximo ciclo) + teto opcional de bônus por ciclo.
- **Auditoria Familiar:** todo lançamento registra qual responsável executou/aprovou (`Pai` ou `Mãe`) + data/hora.

### 3.2. Movimentações, Atalhos & Combos
- **Atalhos 100% configuráveis** na aba `⚙️ Gestão` (criar, editar, reordenar e excluir):
  - **Bonificações** (`+`)
  - **Penalidades** (`-`)
  - **Combos Manuais** (aplica um pacote em 1 toque) e **Combos Automáticos / Streaks** (ex.: *5 dias seguidos sem penalidade = +R\$ 10*).
- **Lançamento Avulso + Estorno:** lançar valores fora dos atalhos e estornar lançamentos feitos por engano (mantendo histórico com **data e hora exata** de cada movimentação, permitindo diferenciar penalidades ou bonificações semelhantes ocorridas no mesmo dia).
- **Resgate / Gasto e Adiantamento (Vale):** registrados em categoria própria, separados de penalidades.

### 3.3. Fluxo de Solicitação & Diálogo
- **Solicitar Bonificação (Filho):** criança clica no atalho, pode anexar **foto ou observação** e envia para a Fila de Aprovação.
- **Revisão em 3 ações (Pais):**
  - **✓ Aprovar Total (+ Bônus Extra opcional):** credita o valor integral imediatamente, com opção de um dos pais acrescentar uma **bonificação extra** quando a criança superar a expectativa.
  - **½ Aprovar Parcial:** ajuste feito por um dos pais com atalhos rápidos de **`75%`**, **`50%`**, **`25%`** ou **valor manual**, enviando observação/motivo para a criança.
  - **✕ Recusar com Motivo:** informa o motivo, que retorna na aba *Meus Pedidos*, em *Alertas* e na fala do Bicci.
- **Direito de Resposta (Contestar Penalidade):** criança pode enviar 1 explicação curta por penalidade recebida, estimulando diálogo respeitoso.

### 3.4. Educação Financeira & Engajamento
- **Avatar Bicci (exclusivo Módulo Filho):** reage às movimentações, explica recusas de forma construtiva, comemora combos e ensina sobre poupança. *(No Módulo Pais, substituído por um Resumo Gerencial objetivo).*
- **Cofrinho com Metas & Rendimento Simulado:** transferir saldo para metas visuais com barra de progresso e taxa de juros mensal configurada pelos pais (ex.: +5% no fechamento).
- **Loja de Privilégios (via Pontos):** os privilégios **não** consomem o dinheiro da mesada. A criança acumula **Pontos** (ganhos em tarefas, combos e desafios) e troca esses pontos por privilégios não-monetários configurados pelos pais (ex.: escolher filme, tempo extra de tela).
- **Missões / Desafios Temporários:** desafios com prazo e prêmio especial lançados pelos pais.
- **Boletim do Ciclo:** resumo visual no fechamento (total ganho, total perdido, top tarefa, penalidade mais frequente, crescimento do cofrinho).

### 3.5. Usabilidade, Personalização & Segurança
- **Perfil e Personalização (`👤 Conta`):** cada usuário pode **adicionar/alterar foto da conta**, **editar o nome de exibição**, escolher seu **tema individual** (*Florença*, *Fintech Roxo*, *Azul Royal* ou *Areia Renascentista*), com estrutura expansível para futuras preferências.
- **Alertas & Lembretes:** fila de notificações, lembretes de fechamento de ciclo e alertas push.
- **PIN de 4 dígitos (e biometria)** para proteger o acesso ao Módulo Pais.

---

## 4. Navegação (Bottom Bar — 4 Abas)

| Aba | Módulo Pais | Módulo Filho |
|---|---|---|
| **1. `🏠 Início`** | Saldo + Totais, Resumo, Fila de Aprovação (`✓` / `½` / `✕`), Bonificações, Penalidades, Combos, `+ Avulso`, Extrato | Saldo + Totais, Avatar Bicci, Solicitar Bonificação, Meus Pedidos (com motivos), Desafios ativos, Extrato |
| **2. `⚙️ Gestão` / `🐷 Cofrinho`** | Regras da Conta por filho, Editor de Atalhos/Combos, Loja de Privilégios, Desafios, Fechamento de Ciclo + Boletim | Metas do Cofrinho, Transferir Saldo, Simulação de Rendimento, Loja de Privilégios |
| **3. `🔔 Alertas`** | Pedidos pendentes, contestação de penalidades, lembretes de fechamento | Bônus/penalidades recebidos, retorno de pedidos (aprovado/parcial/recusado + motivo), lembretes |
| **4. `👤 Conta`** | Responsável ativo (Pai/Mãe), Gerenciar perfis dos filhos, PIN de segurança, Tema individual, Push | Perfil do filho, Tema individual, Lembretes diários |

---

## 5. Modelo de Dados (Supabase / PostgreSQL)

1. `families` — `id`, `name`, `created_at`
2. `users_profile` — `id`, `family_id`, `role` (`parent` | `child`), `display_name`, `avatar_url`, `theme` (`florenca` | `fintech` | `royal` | `areia`), `pin_hash` (apenas pais)
3. `child_accounts` — `id`, `family_id`, `child_user_id`, `balance_mode` (`full` | `accumulative`), `base_allowance`, `cycle_type` (`weekly` | `biweekly` | `monthly`), `cycle_close_day`, `allow_negative`, `bonus_cap`, `savings_interest_rate`, `savings_balance`, `points_balance`
4. `shortcuts` — `id`, `family_id`, `child_account_id` *(null = todos)*, `type` (`bonus` | `penalty` | `combo` | `privilege`), `title`, `amount`, `points_value`, `streak_rule_json`, `active`, `sort_order`
5. `transactions` — `id`, `child_account_id`, `cycle_id`, `type` (`bonus` | `penalty` | `combo` | `spend` | `advance` | `savings_transfer` | `interest` | `reversal` | `points_earn` | `points_redeem`), `title`, `amount`, `points_delta`, `created_by_user_id`, `reversed_tx_id`, `child_explanation`, `created_at` *(timestamp exato com data e hora)*
6. `bonus_requests` — `id`, `child_account_id`, `shortcut_id`, `title`, `requested_amount`, `approved_amount`, `status` (`pending` | `approved` | `partial` | `rejected`), `evidence_photo_url`, `child_note`, `parent_reason`, `reviewed_by_user_id`, `created_at`, `reviewed_at`
7. `savings_goals` — `id`, `child_account_id`, `title`, `target_amount`, `current_amount`, `completed_at`
8. `challenges` — `id`, `child_account_id`, `title`, `reward_amount`, `due_date`, `status` (`active` | `completed` | `expired`)
9. `cycles` — `id`, `child_account_id`, `start_date`, `end_date`, `closed_at`, `closing_balance`, `total_bonus`, `total_penalty`, `payout_action` (`paid` | `carried_over` | `moved_to_savings`)
10. `notifications` — `id`, `user_id`, `title`, `body`, `type`, `read_at`, `created_at`

> **Segurança (RLS):** Todas as tabelas isoladas por `family_id`. Filhos têm permissão de leitura apenas na própria `child_account` e escrita apenas em `bonus_requests` (insert), `transactions.child_explanation` (update único) e `users_profile.theme`.

---

## 6. Plano de Construção em Ondas

- **Onda 1 — Fundação & Motor Financeiro:** Setup React + Vite + Tailwind + PWA + Supabase Schema/RLS + testes unitários do motor de saldo (*Saldo Cheio* vs *Acumulativo*, estorno, travas de piso/teto e fechamento de ciclo).
- **Onda 2 — Core Pais & Filhos:** Autenticação familiar + PIN dos pais, aba `🏠 Início` (Saldo, Totais, Bonificações, Penalidades, Combos, Avulso, Extrato), Fila de Aprovação (`✓` / `½` / `✕` com motivo e foto), aba `⚙️ Gestão` (Regras + Editor de Atalhos) e `👤 Conta` (Temas individuais).
- **Onda 3 — Educação Financeira & Engajamento:** Avatar Bicci dinâmico, aba `🐷 Cofrinho` (metas + rendimento), Loja de Privilégios, Desafios temporários, Direito de Resposta em penalidades, Boletim do Ciclo e aba `🔔 Alertas` + Web Push.
- **Onda 4 — Polimento & Deploy:** Ícones/Splash PWA do Bicci, deploy gratuito na Vercel/Cloudflare Pages e instalação nos celulares da família.
