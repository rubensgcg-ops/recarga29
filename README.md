# Recarga 29

Lembrete de recarga **TIM pré-pago a cada 29 dias**, com o máximo de automação possível
sem depender de API da operadora que não existe para pessoa física.

PWA instalável (Android e iPhone), sem backend, sem login, sem guardar cartão.
Todos os dados ficam no `localStorage` do próprio aparelho.

## O que ele faz

- Conta os dias até a próxima recarga (ciclo configurável, padrão **29**) e mostra o atraso.
- **“Recarregar agora”**: copia seu número e abre a recarga da TIM em um toque.
- **“Já recarreguei”**: registra a recarga, guarda histórico e reinicia a contagem.
- **Notificações** no horário escolhido, com opção de avisar 1 dia antes (funciona com o app aberto).
- **Exporta `.ics`**: 24 eventos no calendário, um a cada 29 dias, com dois alarmes cada
  (véspera e dia). Esse é o lembrete que toca **mesmo com o app fechado**.
- Backup/restauração em JSON.
- Instalável na tela de início (manifest + service worker, funciona offline).

## Rodar

Precisa de Node 18+ (testado no 24):

```powershell
cd C:\Users\Rubens\Documents\recarga-29
node server.mjs
```

Abra <http://localhost:8090>.

> Abrir `index.html` com dois cliques funciona para o básico, mas **service worker e
> instalação PWA só funcionam em `http://localhost` ou HTTPS** — por isso o servidor.

### No celular

1. Descubra o IP do PC: `ipconfig` (ex.: `192.168.0.10`).
2. No celular, na mesma rede Wi-Fi: `http://192.168.0.10:8090`.
3. Android/Chrome: menu ⋮ → **Instalar aplicativo**. iPhone/Safari: Compartilhar → **Adicionar à Tela de Início**.

Para usar fora de casa, hospede a pasta em qualquer estático (GitHub Pages, Netlify, Cloudflare Pages) — é só subir os arquivos.

> Ao alterar `app.js`, `styles.css` ou `ics.js`, troque a versão em `sw.js`
> (`const CACHE = 'recarga29-v2';`) para o service worker não servir a versão antiga.

## Primeiro uso

1. Preencha número (com DDD), valor e a data da **última recarga**.
2. Toque em **Salvar plano**.
3. Toque em **Baixar lembretes para o calendário (.ics)** e abra o arquivo (escolha Google Agenda/Calendário).
4. Ative as notificações, se quiser o aviso também dentro do app.

## Limites (honestos)

- **Não paga sozinho.** A TIM não tem API pública de recarga; automação por acessibilidade
  viola os termos e quebra a cada atualização. O app automatiza o que dá: lembrar, abrir,
  copiar o número e registrar.
- **Notificação web não dispara com o app fechado** (limite dos navegadores). Por isso o `.ics`
  é o mecanismo principal de lembrete — ele usa o alarme do sistema.
- O `.ics` gera 24 ciclos (~2 anos). Depois disso, baixe de novo.
- Não é app oficial da TIM. O pagamento continua sendo feito por você no Meu TIM / site.

## Estrutura

```
index.html          interface
styles.css          estilos
app.js              estado, contagem, notificações, ações
ics.js              gerador de calendário (testável no Node)
sw.js               cache offline + clique na notificação
manifest.webmanifest
icon.svg
server.mjs          servidor estático local
```

## Testar

```powershell
node --check app.js
node --check ics.js
node --check sw.js
node -e "const {build}=require('./ics.js'); const s=build({due:new Date(2026,11,30),amount:30,phone:'(11) 91234-5678'}); console.log(s.split('BEGIN:VEVENT').length-1+' eventos'); console.log(s.slice(0,220))"
```

## Próximos passos possíveis

1. **Recarga 100% automática**: backend com agendador (BullMQ/cron) + API de recarga
   (Celcoin, Stone OpenBank) + cobrança recorrente tokenizada (Asaas/Pagar.me).
   Exige CNPJ, contrato e conta pré-financiada no agregador.
2. **App nativo** (React Native/Flutter): notificação local confiável sem depender do calendário.
3. **Widget na tela de início** com os dias restantes.
