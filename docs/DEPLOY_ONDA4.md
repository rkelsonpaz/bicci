# Guia Rápido — Onda 4 (Nuvem & Celulares)

## Passo 1: Criar o banco gratuito no Supabase (2 min)
1. Acesse https://supabase.com e clique em **New Project** (plano Free).
2. No menu lateral esquerdo, vá em **SQL Editor** → **New query**.
3. Cole todo o conteúdo de `supabase/migrations/001_bicci_schema.sql` e clique em **Run**.
4. Vá em **Project Settings** → **API** e copie:
   - `Project URL` (`VITE_SUPABASE_URL`)
   - `anon public` (`VITE_SUPABASE_ANON_KEY`)
5. Crie o arquivo `.env.local` na raiz de `C:\Users\Kelson PC\AI Projects\bicci` (usando `.env.example` como base).

## Passo 2: Publicar grátis na Vercel (2 min)
1. Suba a pasta `bicci` para um repositório privado no seu GitHub.
2. Acesse https://vercel.com → **Add New Project** → importe o repositório `bicci`.
3. Em **Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Clique em **Deploy** (o `vercel.json` já está configurado).

## Passo 3: Instalar nos celulares (Android & iOS)
- **Android (Chrome):** abra o link da Vercel → menu `⋮` → **Adicionar à tela inicial**.
- **iPhone (Safari):** abra o link da Vercel → botão Compartilhar → **Adicionar à Tela de Início**.
