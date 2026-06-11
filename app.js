/* =====================================================================
   App de Controle de Rações
   - Funciona OFFLINE (modo local) usando o próprio celular.
   - Se o firebase-config.js estiver preenchido, sincroniza na NUVEM
     e pede login (e-mail e senha), funcionando em vários aparelhos.
   ===================================================================== */

/* ---------- Estado ---------- */
let state = { clientes: [], produtos: [], vendas: [], pagamentos: [] };
let modoNuvem = false;
let uid = null;
let dbRef = null;        // referência do documento no Firestore
let salvando = false;

/* ---------- Utilidades ---------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const fmt = (n) => "R$ " + (Number(n) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hoje = () => new Date().toISOString().slice(0, 10);
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return isNaN(n) ? 0 : n; };
function dataBR(iso) { if (!iso) return ""; const [a, m, d] = iso.slice(0,10).split("-"); return `${d}/${m}/${a}`; }

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("mostra");
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("mostra"), 2200);
}

/* ---------- Persistência ---------- */
function salvarLocal() { localStorage.setItem("racoes_dados", JSON.stringify(state)); }
function carregarLocal() {
  try { const d = JSON.parse(localStorage.getItem("racoes_dados")); if (d) state = Object.assign(state, d); } catch (e) {}
}

async function salvar() {
  if (modoNuvem && dbRef) {
    salvando = true;
    try { await dbRef.set(state); } catch (e) { console.error(e); toast("Sem internet — salvo no aparelho"); }
    salvando = false;
  } else {
    salvarLocal();
  }
  renderTudo();
}

/* ---------- Cálculos ---------- */
function saldoCliente(clienteId) {
  const deve = state.vendas
    .filter(v => v.clienteId === clienteId && v.tipo === "fiado")
    .reduce((s, v) => s + v.total, 0);
  const pagou = state.pagamentos
    .filter(p => p.clienteId === clienteId)
    .reduce((s, p) => s + p.valor, 0);
  return deve - pagou;
}
function totalAReceber() {
  return state.clientes.reduce((s, c) => s + Math.max(0, saldoCliente(c.id)), 0);
}
function vendasNoPeriodo(periodo) {
  const h = hoje(); const mes = h.slice(0, 7);
  return state.vendas.filter(v => {
    if (periodo === "hoje") return v.data.slice(0,10) === h;
    if (periodo === "mes") return v.data.slice(0,7) === mes;
    return true;
  });
}
const somaTotal = (vs) => vs.reduce((s, v) => s + v.total, 0);
const somaLucro = (vs) => vs.reduce((s, v) => s + v.lucro, 0);

/* ---------- Render ---------- */
function renderTudo() {
  renderInicio(); renderFiado(); renderProdutos(); renderRelatorios();
}

function renderInicio() {
  const vh = vendasNoPeriodo("hoje"), vm = vendasNoPeriodo("mes");
  $("#rVendasHoje").textContent = fmt(somaTotal(vh));
  $("#rLucroHoje").textContent = fmt(somaLucro(vh));
  $("#rVendasMes").textContent = fmt(somaTotal(vm));
  $("#rAReceber").textContent = fmt(totalAReceber());

  const avisos = [];
  const baixos = state.produtos.filter(p => p.estoque <= (p.estoqueMin || 0) && (p.estoqueMin || 0) > 0);
  baixos.forEach(p => avisos.push(`<div class="item"><div><div class="nome">${p.nome}</div><div class="info">Estoque baixo: ${p.estoque} ${p.unidade||"un"}</div></div><span class="badge baixo">repor</span></div>`));
  const devedores = state.clientes.filter(c => saldoCliente(c.id) > 0);
  if (devedores.length) avisos.push(`<div class="item"><div><div class="nome">${devedores.length} cliente(s) devendo</div><div class="info">Total: ${fmt(totalAReceber())}</div></div><span class="badge deve">ver fiado</span></div>`);
  $("#listaAvisos").innerHTML = avisos.length ? avisos.join("") : `<div class="vazio">Tudo certo por aqui 👍</div>`;
}

function renderFiado() {
  $("#fTotalDeve").textContent = fmt(totalAReceber());
  if (!state.clientes.length) { $("#listaClientes").innerHTML = `<div class="vazio">Nenhum cliente ainda.<br>Toque no botão + para adicionar.</div>`; return; }
  const ordenados = [...state.clientes].sort((a, b) => saldoCliente(b.id) - saldoCliente(a.id));
  $("#listaClientes").innerHTML = ordenados.map(c => {
    const s = saldoCliente(c.id);
    const badge = s > 0 ? `<span class="badge deve">${fmt(s)}</span>` : `<span class="badge ok">em dia</span>`;
    return `<div class="item" onclick="abrirCliente('${c.id}')">
      <div><div class="nome">${c.nome}</div><div class="info">${c.telefone || "sem telefone"}</div></div>
      <div class="dir">${badge}</div></div>`;
  }).join("");
}

function renderProdutos() {
  if (!state.produtos.length) { $("#listaProdutos").innerHTML = `<div class="vazio">Nenhum produto ainda.<br>Toque no botão + para adicionar.</div>`; return; }
  $("#listaProdutos").innerHTML = [...state.produtos].sort((a,b)=>a.nome.localeCompare(b.nome)).map(p => {
    const margem = p.preco > 0 ? ((p.preco - p.custo) / p.preco * 100) : 0;
    const lucroUn = p.preco - p.custo;
    const baixo = p.estoque <= (p.estoqueMin || 0) && (p.estoqueMin || 0) > 0;
    return `<div class="item" onclick="abrirProduto('${p.id}')">
      <div><div class="nome">${p.nome}</div>
        <div class="info">Custo ${fmt(p.custo)} · Venda ${fmt(p.preco)} · Lucro ${fmt(lucroUn)} (${margem.toFixed(0)}%)</div></div>
      <div class="dir"><div class="nome">${p.estoque} ${p.unidade||"un"}</div>
        ${baixo ? '<span class="badge baixo">baixo</span>' : ''}</div></div>`;
  }).join("");
}

function renderRelatorios() {
  const per = $("#relPeriodo").value;
  const vs = vendasNoPeriodo(per);
  $("#relFat").textContent = fmt(somaTotal(vs));
  $("#relLucro").textContent = fmt(somaLucro(vs));
  $("#relQtd").textContent = vs.length;
  $("#relFiado").textContent = fmt(somaTotal(vs.filter(v => v.tipo === "fiado")));

  const cont = {};
  vs.forEach(v => v.itens.forEach(it => {
    cont[it.nome] = cont[it.nome] || { qtd: 0, total: 0 };
    cont[it.nome].qtd += it.qtd; cont[it.nome].total += it.qtd * it.preco;
  }));
  const top = Object.entries(cont).sort((a, b) => b[1].total - a[1].total).slice(0, 5);
  $("#relTop").innerHTML = top.length ? top.map(([nome, d]) =>
    `<div class="item"><div><div class="nome">${nome}</div><div class="info">${d.qtd} vendidos</div></div><div class="dir"><div class="nome">${fmt(d.total)}</div></div></div>`
  ).join("") : `<div class="vazio">Sem vendas no período.</div>`;

  const vsOrd = [...vs].sort((a, b) => b.data.localeCompare(a.data));
  $("#relVendas").innerHTML = vsOrd.length ? vsOrd.map(v => {
    const cli = v.clienteId ? (state.clientes.find(c => c.id === v.clienteId)?.nome || "cliente") : "À vista";
    const tag = v.tipo === "fiado" ? `<span class="badge deve">fiado</span>` : `<span class="badge ok">pago</span>`;
    return `<div class="item"><div><div class="nome">${fmt(v.total)} · ${tag}</div>
      <div class="info">${dataBR(v.data)} · ${cli} · lucro ${fmt(v.lucro)}</div></div>
      <button class="x" onclick="excluirVenda('${v.id}')" style="background:none;border:none;color:#c0392b;font-size:18px;">🗑</button></div>`;
  }).join("") : `<div class="vazio">Sem vendas no período.</div>`;
}

/* ---------- Navegação ---------- */
const titulos = { inicio: "Início", fiado: "Fiado / Clientes", produtos: "Produtos", relatorios: "Relatórios" };
function irPara(tela) {
  $$(".tela").forEach(t => t.classList.remove("ativa"));
  $("#tela-" + tela).classList.add("ativa");
  $$("nav button").forEach(b => b.classList.toggle("ativa", b.dataset.tela === tela));
  $("#tituloTela").textContent = titulos[tela];
  window.scrollTo(0, 0);
}
$$("nav button").forEach(b => b.addEventListener("click", () => irPara(b.dataset.tela)));

/* ---------- Modais ---------- */
function abrirModal(html) { $("#modalConteudo").innerHTML = html; $("#modalBg").classList.add("ativa"); }
function fecharModal() { $("#modalBg").classList.remove("ativa"); }
$("#modalBg").addEventListener("click", (e) => { if (e.target.id === "modalBg") fecharModal(); });

/* O botão + abre a ação certa conforme a tela atual */
$("#fab").addEventListener("click", () => {
  const ativa = [...$$("nav button")].find(b => b.classList.contains("ativa")).dataset.tela;
  if (ativa === "produtos") formProduto();
  else if (ativa === "fiado") formCliente();
  else formVenda(); // início e relatórios -> registrar venda
});

/* ---------- Clientes ---------- */
function formCliente(c) {
  c = c || {};
  abrirModal(`
    <h2>${c.id ? "Editar cliente" : "Novo cliente"}</h2>
    <div class="campo"><label>Nome</label><input id="cNome" value="${c.nome || ""}" placeholder="Ex: João da padaria"/></div>
    <div class="campo"><label>Telefone (opcional)</label><input id="cTel" value="${c.telefone || ""}" placeholder="(00) 00000-0000"/></div>
    <button class="btn" onclick="salvarCliente('${c.id || ""}')">Salvar</button>
    <div class="acoes-linha"><button class="btn cinza" onclick="fecharModal()">Cancelar</button></div>
  `);
}
function salvarCliente(cid) {
  const nome = $("#cNome").value.trim();
  if (!nome) return toast("Informe o nome");
  if (cid) { const c = state.clientes.find(x => x.id === cid); c.nome = nome; c.telefone = $("#cTel").value.trim(); }
  else state.clientes.push({ id: id(), nome, telefone: $("#cTel").value.trim() });
  fecharModal(); salvar(); toast("Cliente salvo");
}
function abrirCliente(cid) {
  const c = state.clientes.find(x => x.id === cid);
  const s = saldoCliente(cid);
  const compras = state.vendas.filter(v => v.clienteId === cid).sort((a,b)=>b.data.localeCompare(a.data));
  const pags = state.pagamentos.filter(p => p.clienteId === cid).sort((a,b)=>b.data.localeCompare(a.data));
  const hist = [
    ...compras.map(v => ({ data: v.data, txt: `Compra ${v.tipo==="fiado"?"(fiado)":"(à vista)"}`, val: v.total, cor: "#c0392b" })),
    ...pags.map(p => ({ data: p.data, txt: "Pagamento", val: -p.valor, cor: "#1f7a3d" }))
  ].sort((a, b) => b.data.localeCompare(a.data));

  abrirModal(`
    <h2>${c.nome}</h2>
    <div class="card deve" style="margin-bottom:12px;"><div class="rotulo">Saldo devedor</div><div class="valor">${fmt(Math.max(0,s))}</div></div>
    ${s > 0 ? `<button class="btn" onclick="formPagamento('${cid}')">Registrar pagamento</button>` : ""}
    <div class="acoes-linha">
      <button class="btn sec" onclick="formVenda('${cid}')">Nova compra</button>
      <button class="btn cinza" onclick="formCliente(${JSON.stringify(c).replace(/"/g,'&quot;')})">Editar</button>
    </div>
    <div class="secao-titulo">Histórico</div>
    ${hist.length ? hist.map(h => `<div class="item"><div><div class="nome" style="color:${h.cor}">${h.txt}</div><div class="info">${dataBR(h.data)}</div></div><div class="dir"><div class="nome" style="color:${h.cor}">${h.val<0?"- ":""}${fmt(Math.abs(h.val))}</div></div></div>`).join("") : '<div class="vazio">Sem movimentações.</div>'}
    <div class="acoes-linha" style="margin-top:14px;"><button class="btn vermelho" onclick="excluirCliente('${cid}')">Excluir cliente</button></div>
  `);
}
function excluirCliente(cid) {
  if (saldoCliente(cid) > 0 && !confirm("Este cliente ainda deve. Excluir mesmo assim?")) return;
  if (!confirm("Excluir este cliente?")) return;
  state.clientes = state.clientes.filter(c => c.id !== cid);
  fecharModal(); salvar(); toast("Cliente excluído");
}

/* ---------- Pagamento de fiado ---------- */
function formPagamento(cid) {
  const s = saldoCliente(cid);
  abrirModal(`
    <h2>Registrar pagamento</h2>
    <p class="ajuda">Saldo atual: ${fmt(s)}</p>
    <div class="campo"><label>Valor pago (R$)</label><input id="pValor" type="number" inputmode="decimal" value="${s.toFixed(2)}"/></div>
    <button class="btn" onclick="salvarPagamento('${cid}')">Confirmar</button>
    <div class="acoes-linha"><button class="btn cinza" onclick="abrirCliente('${cid}')">Voltar</button></div>
  `);
}
function salvarPagamento(cid) {
  const v = num($("#pValor").value);
  if (v <= 0) return toast("Informe um valor");
  state.pagamentos.push({ id: id(), clienteId: cid, data: hoje(), valor: v });
  fecharModal(); salvar(); toast("Pagamento registrado");
}

/* ---------- Produtos ---------- */
function formProduto(p) {
  p = p || {};
  abrirModal(`
    <h2>${p.id ? "Editar produto" : "Novo produto"}</h2>
    <div class="campo"><label>Nome da ração/produto</label><input id="pNome" value="${p.nome || ""}" placeholder="Ex: Ração Cão Adulto 15kg"/></div>
    <div class="campo"><label>Preço de CUSTO (quanto você paga)</label><input id="pCusto" type="number" inputmode="decimal" value="${p.custo ?? ""}" placeholder="0,00"/></div>
    <div class="campo"><label>Preço de VENDA (quanto você vende)</label><input id="pPreco" type="number" inputmode="decimal" value="${p.preco ?? ""}" placeholder="0,00"/></div>
    <div class="ajuda" id="pMargem" style="margin-bottom:10px;"></div>
    <div class="campo"><label>Quantidade em estoque</label><input id="pEstoque" type="number" inputmode="decimal" value="${p.estoque ?? 0}"/></div>
    <div class="campo"><label>Avisar quando o estoque chegar em</label><input id="pEstoqueMin" type="number" inputmode="decimal" value="${p.estoqueMin ?? 0}" placeholder="0 = não avisar"/></div>
    <div class="campo"><label>Unidade</label><input id="pUnidade" value="${p.unidade || "un"}" placeholder="un, kg, saco..."/></div>
    <button class="btn" onclick="salvarProduto('${p.id || ""}')">Salvar</button>
    <div class="acoes-linha"><button class="btn cinza" onclick="fecharModal()">Cancelar</button></div>
  `);
  const calc = () => {
    const c = num($("#pCusto").value), v = num($("#pPreco").value);
    const m = v > 0 ? ((v - c) / v * 100) : 0;
    $("#pMargem").textContent = v > 0 ? `Lucro por unidade: ${fmt(v - c)} · Margem: ${m.toFixed(1)}%` : "";
  };
  $("#pCusto").addEventListener("input", calc); $("#pPreco").addEventListener("input", calc); calc();
}
function salvarProduto(pid) {
  const nome = $("#pNome").value.trim(); if (!nome) return toast("Informe o nome");
  const dados = { nome, custo: num($("#pCusto").value), preco: num($("#pPreco").value),
    estoque: num($("#pEstoque").value), estoqueMin: num($("#pEstoqueMin").value), unidade: $("#pUnidade").value.trim() || "un" };
  if (pid) Object.assign(state.produtos.find(x => x.id === pid), dados);
  else state.produtos.push(Object.assign({ id: id() }, dados));
  fecharModal(); salvar(); toast("Produto salvo");
}
function abrirProduto(pid) {
  const p = state.produtos.find(x => x.id === pid);
  abrirModal(`
    <h2>${p.nome}</h2>
    <div class="acoes-linha"><button class="btn sec" onclick='formProduto(${JSON.stringify(p).replace(/'/g,"&#39;")})'>Editar</button>
    <button class="btn vermelho" onclick="excluirProduto('${pid}')">Excluir</button></div>
    <div class="acoes-linha"><button class="btn cinza" onclick="fecharModal()">Fechar</button></div>
  `);
}
function excluirProduto(pid) {
  if (!confirm("Excluir este produto?")) return;
  state.produtos = state.produtos.filter(p => p.id !== pid);
  fecharModal(); salvar(); toast("Produto excluído");
}

/* ---------- Venda ---------- */
let carrinho = [];
function formVenda(clienteIdFixo) {
  carrinho = [];
  const opcoesCli = `<option value="">À vista (sem fiado)</option>` +
    state.clientes.map(c => `<option value="${c.id}" ${c.id===clienteIdFixo?"selected":""}>${c.nome}</option>`).join("");
  const opcoesProd = state.produtos.map(p => `<option value="${p.id}">${p.nome} — ${fmt(p.preco)}</option>`).join("");
  abrirModal(`
    <h2>Nova venda</h2>
    ${state.produtos.length ? "" : '<p class="ajuda">Cadastre produtos primeiro (aba Produtos) para o lucro ser calculado.</p>'}
    <div class="campo"><label>Produto</label><select id="vProduto">${opcoesProd || '<option value="">— nenhum produto —</option>'}</select></div>
    <div class="acoes-linha" style="margin-bottom:6px;">
      <div class="campo" style="flex:1;margin:0;"><label>Qtd</label><input id="vQtd" type="number" inputmode="decimal" value="1"/></div>
      <button class="btn peq" style="align-self:flex-end;" onclick="addItem()">Adicionar</button>
    </div>
    <div class="itens-venda" id="vItens"><div class="vazio" style="padding:10px;">Nenhum item ainda</div></div>
    <div class="campo"><label>Cliente</label><select id="vCliente" ${clienteIdFixo?"disabled":""}>${opcoesCli}</select></div>
    <div class="campo"><label>Pagamento</label>
      <select id="vTipo"><option value="avista">À vista (pago)</option><option value="fiado" ${clienteIdFixo?"selected":""}>Fiado (anotar)</option></select></div>
    <div class="card" style="margin-bottom:10px;"><div class="rotulo">Total da venda</div><div class="valor" id="vTotal">R$ 0,00</div></div>
    <button class="btn" onclick="salvarVenda('${clienteIdFixo||""}')">Finalizar venda</button>
    <div class="acoes-linha"><button class="btn cinza" onclick="fecharModal()">Cancelar</button></div>
  `);
}
function addItem() {
  const pid = $("#vProduto").value; const qtd = num($("#vQtd").value);
  if (!pid) return toast("Selecione um produto");
  if (qtd <= 0) return toast("Quantidade inválida");
  const p = state.produtos.find(x => x.id === pid);
  carrinho.push({ produtoId: p.id, nome: p.nome, qtd, preco: p.preco, custo: p.custo });
  renderCarrinho();
}
function removerItem(i) { carrinho.splice(i, 1); renderCarrinho(); }
function renderCarrinho() {
  const box = $("#vItens");
  if (!carrinho.length) { box.innerHTML = '<div class="vazio" style="padding:10px;">Nenhum item ainda</div>'; $("#vTotal").textContent = fmt(0); return; }
  box.innerHTML = carrinho.map((it, i) =>
    `<div class="item-venda"><span>${it.qtd}x ${it.nome}</span><span>${fmt(it.qtd*it.preco)} <button class="x" onclick="removerItem(${i})">×</button></span></div>`
  ).join("");
  $("#vTotal").textContent = fmt(carrinho.reduce((s, it) => s + it.qtd * it.preco, 0));
}
function salvarVenda(clienteIdFixo) {
  if (!carrinho.length) return toast("Adicione pelo menos um item");
  const total = carrinho.reduce((s, it) => s + it.qtd * it.preco, 0);
  const custo = carrinho.reduce((s, it) => s + it.qtd * it.custo, 0);
  const tipo = $("#vTipo").value;
  const clienteId = clienteIdFixo || $("#vCliente").value || null;
  if (tipo === "fiado" && !clienteId) return toast("Escolha o cliente para venda fiado");
  // baixa de estoque
  carrinho.forEach(it => { const p = state.produtos.find(x => x.id === it.produtoId); if (p) p.estoque = Math.round((p.estoque - it.qtd) * 1000) / 1000; });
  state.vendas.push({ id: id(), data: hoje(), itens: carrinho.map(i => ({ ...i })), total, custo, lucro: total - custo, tipo, clienteId });
  fecharModal(); salvar(); toast("Venda registrada ✅");
}
function excluirVenda(vid) {
  if (!confirm("Excluir esta venda? O estoque será devolvido.")) return;
  const v = state.vendas.find(x => x.id === vid);
  if (v) v.itens.forEach(it => { const p = state.produtos.find(x => x.id === it.produtoId); if (p) p.estoque += it.qtd; });
  state.vendas = state.vendas.filter(x => x.id !== vid);
  salvar(); toast("Venda excluída");
}

$("#relPeriodo").addEventListener("change", renderRelatorios);

/* ---------- Inicialização: nuvem ou local ---------- */
function ehConfigValida(c) { return c && c.apiKey && c.apiKey !== "COLE_AQUI" && c.projectId && c.projectId !== "COLE_AQUI"; }

function iniciarLocal() {
  modoNuvem = false;
  carregarLocal();
  $("#modoTexto").textContent = "Modo local (neste aparelho)";
  $("#avisoLocal").style.display = "block";
  renderTudo();
}

function iniciarNuvem() {
  modoNuvem = true;
  firebase.initializeApp(window.firebaseConfig);
  const auth = firebase.auth();
  const fs = firebase.firestore();
  fs.enablePersistence({ synchronizeTabs: true }).catch(() => {});

  // Login
  $("#btnEntrar").addEventListener("click", async () => {
    const email = $("#loginEmail").value.trim(), senha = $("#loginSenha").value;
    $("#loginErro").textContent = "";
    if (!email || !senha) { $("#loginErro").textContent = "Preencha e-mail e senha."; return; }
    try {
      if ($("#btnEntrar").dataset.modo === "criar") await auth.createUserWithEmailAndPassword(email, senha);
      else await auth.signInWithEmailAndPassword(email, senha);
    } catch (e) { $("#loginErro").textContent = traduzErro(e.code); }
  });
  $("#btnAlternar").addEventListener("click", () => {
    const criar = $("#btnEntrar").dataset.modo === "criar";
    $("#btnEntrar").dataset.modo = criar ? "" : "criar";
    $("#btnEntrar").textContent = criar ? "Entrar" : "Criar conta";
    $("#btnAlternar").textContent = criar ? "Não tenho conta — criar agora" : "Já tenho conta — entrar";
  });
  $("#btnSair").addEventListener("click", () => auth.signOut());

  auth.onAuthStateChanged(user => {
    if (user) {
      uid = user.uid;
      dbRef = fs.collection("lojas").doc(uid);
      $("#login").classList.remove("ativa");
      $("#btnSair").style.display = "block";
      $("#modoTexto").textContent = "Nuvem · " + user.email;
      dbRef.onSnapshot(doc => {
        if (doc.exists) { const d = doc.data(); state = { clientes: d.clientes||[], produtos: d.produtos||[], vendas: d.vendas||[], pagamentos: d.pagamentos||[] }; }
        renderTudo();
      });
    } else {
      $("#login").classList.add("ativa");
      $("#btnSair").style.display = "none";
    }
  });
}
function traduzErro(code) {
  const m = {
    "auth/invalid-email": "E-mail inválido.",
    "auth/user-not-found": "Usuário não encontrado.",
    "auth/wrong-password": "Senha incorreta.",
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/email-already-in-use": "Este e-mail já tem conta. Toque em 'entrar'.",
    "auth/weak-password": "A senha precisa de pelo menos 6 caracteres.",
    "auth/network-request-failed": "Sem internet."
  };
  return m[code] || "Erro: " + code;
}

if (ehConfigValida(window.firebaseConfig)) iniciarNuvem(); else iniciarLocal();

/* ---------- Service worker (funcionar offline) ---------- */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js").catch(() => {}));
}
