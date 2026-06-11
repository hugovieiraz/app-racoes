# 🐾 Controle de Rações — Guia do Lego

Este é o app que você vai entregar pro seu irmão. Ele serve pra controlar **fiado dos clientes, margem de lucro, estoque e relatórios** de vendas.

O app já **funciona do jeito que está** (modo local, só no celular). Se quiser que ele **sincronize na nuvem** e funcione em vários aparelhos, siga a Parte 2.

---

## ✅ O que o app faz

- **Fiado / Clientes:** cadastra clientes, anota o que cada um comprou fiado, a data, e mostra quanto cada um deve. Quando o cliente paga, você registra e o saldo abaixa sozinho.
- **Produtos / Margem:** cadastra cada ração com o preço de **custo** e de **venda**. O app calcula sozinho o **lucro por unidade** e a **margem (%)**.
- **Vendas:** registra a venda (à vista ou fiado), dá baixa no estoque automaticamente e guarda o lucro.
- **Estoque:** mostra a quantidade e avisa quando uma ração está acabando.
- **Relatórios:** faturamento, lucro e produtos mais vendidos por dia, mês ou geral.

---

## PARTE 1 — Testar agora no seu computador

1. Abra a pasta do projeto.
2. Dê dois cliques no arquivo **`index.html`** — ele abre no navegador e já funciona.

> Para usar no celular de verdade (com ícone na tela inicial), ele precisa estar publicado na internet. É isso que a Parte 3 faz, de graça, com o GitHub.

---

## PARTE 2 — Ligar a nuvem (sincronizar em vários aparelhos) — *opcional*

Sem isso, o app funciona, mas os dados ficam só num aparelho. Com isso, seu irmão entra com e-mail e senha e vê tudo de qualquer celular.

### 2.1 Criar o projeto no Firebase (de graça)

1. Acesse **https://console.firebase.google.com** e entre com uma conta Google.
2. Clique em **“Adicionar projeto”**, dê um nome (ex: `racoes-irmao`) e siga clicando em continuar. Pode desativar o Google Analytics.
3. Dentro do projeto, no menu lateral, clique em **Criar > Authentication > Vamos começar** e ative **“E-mail/senha”**.
4. Ainda no menu, clique em **Criar > Firestore Database > Criar banco de dados**. Escolha **“Iniciar no modo de produção”** e a região mais próxima (ex: `southamerica-east1`).
5. Em Firestore, abra a aba **“Regras”** e cole exatamente isto, depois clique em **Publicar**:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /lojas/{userId} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```

   *(Isso garante que cada conta só enxerga os próprios dados.)*

### 2.2 Pegar a configuração e colar no app

1. No Firebase, clique na **engrenagem ⚙ > Configurações do projeto**.
2. Role até **“Seus apps”** e clique no ícone **`</>`** (Web). Dê um apelido e registre.
3. Vai aparecer um trecho com `const firebaseConfig = { ... }`. Copie os valores.
4. Abra o arquivo **`firebase-config.js`** (do projeto) e substitua cada `"COLE_AQUI"` pelo valor correspondente. Exemplo de como deve ficar:

   ```js
   window.firebaseConfig = {
     apiKey: "AIzaSy...",
     authDomain: "racoes-irmao.firebaseapp.com",
     projectId: "racoes-irmao",
     storageBucket: "racoes-irmao.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123...:web:abc..."
   };
   ```

5. Salve o arquivo. Pronto — o app agora vai pedir login e sincronizar na nuvem.

---

## PARTE 3 — Publicar no GitHub (pra abrir no celular)

Você já tem conta no GitHub. Vamos colocar o app online de graça com o **GitHub Pages**.

1. Entre em **https://github.com** e clique em **New** (novo repositório).
2. Nome: `app-racoes`. Marque **Public**. Clique em **Create repository**.
3. Na página do repositório, clique em **“uploading an existing file”** (ou **Add file > Upload files**).
4. Arraste **todos os arquivos da pasta** (o `index.html`, `app.js`, `firebase-config.js`, `manifest.webmanifest`, `service-worker.js` **e a pasta `icons`**). Clique em **Commit changes**.
5. No repositório, vá em **Settings > Pages**.
6. Em **“Branch”**, escolha **`main`** e a pasta **`/ (root)`**, e clique em **Save**.
7. Espere ~1 minuto e atualize a página. Vai aparecer um link tipo:
   `https://SEU-USUARIO.github.io/app-racoes/`

Esse link é o app! 🎉

### Instalar no celular do seu irmão

1. Abra o link acima no **Chrome do celular**.
2. Toque no menu **⋮** (três pontinhos) > **“Adicionar à tela inicial”** / **“Instalar app”**.
3. Vai virar um ícone na tela inicial, igual um app normal. Pode usar no dia a dia, inclusive sem internet.

---

## 💡 Ideias pra melhorar depois

- **Botão de WhatsApp** pra cobrar quem está devendo (manda mensagem pronta com o valor).
- **Backup/exportar** os dados em arquivo, por segurança.
- **Vendas por categoria** (cão, gato, aves) pra ver o que dá mais lucro.
- **Comprovante** de venda pra enviar ao cliente.
- **Vários funcionários** com o mesmo login.

É só me pedir que eu adiciono qualquer uma dessas.

---

### Dúvidas comuns

- **“Não preciso de nuvem agora.”** Sem problema: pule a Parte 2. O app funciona local. Dá pra ligar a nuvem depois.
- **“É seguro?”** Cada conta (e-mail/senha) só vê os próprios dados, por causa da regra que você colou no Firestore.
- **“É de graça?”** Sim. GitHub Pages e o plano Spark do Firebase são gratuitos e sobram pra um comércio pequeno.
