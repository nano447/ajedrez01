// JavaScript = el cerebro de la página: hace que las cosas pasen
// chess.js sabe todas las reglas del ajedrez (jaque, enroque, captura al paso...)
import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

// ---------- 1. Variables: cajitas donde guardamos información ----------
const juego = new Chess();      // la partida
let miColor = null;             // "w" (blancas) o "b" (negras)
let seleccion = null;           // casilla que el jugador tocó
let conexion = null;            // el "cable" con el otro jugador
let peer = null;
let terminada = false;
const PREFIJO = "ajedrez-maximo-"; // para que nuestros códigos no choquen con otros

// Dibujos de las piezas: imágenes 2D (estilo "cburnett", el de Lichess)
const DIBUJOS = { p: "♟", r: "♜", n: "♞", b: "♝", q: "♛", k: "♚" };
const RUTA_PIEZAS = "https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/cburnett/";
// Sonidos de ajedrez reales (los de Lichess): mover, capturar, jaque y fin
const RUTA_SONIDOS = "https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/sound/standard/";
const SONIDOS = {};
for (const s of ["Move", "Capture", "Check", "GenericNotify"]) {
  SONIDOS[s] = new Audio(RUTA_SONIDOS + s + ".mp3");
  SONIDOS[s].preload = "auto";
}
function sonar(nombre) {
  const a = SONIDOS[nombre].cloneNode(); // copia para que suene aunque el anterior no termine
  a.play().catch(() => {});
}
function sonidoDeJugada() {
  const h = juego.history({ verbose: true });
  const ultima = h[h.length - 1];
  if (!ultima) return;
  if (juego.isGameOver()) sonar("GenericNotify");
  else if (juego.inCheck()) sonar("Check");
  else if (ultima.captured) sonar("Capture");
  else sonar("Move");
}

function imagenPieza(color, tipo) {
  const img = document.createElement("img");
  img.src = RUTA_PIEZAS + color + tipo.toUpperCase() + ".svg"; // ej: wK.svg = rey blanco
  img.alt = DIBUJOS[tipo];
  img.className = "pieza";
  img.draggable = false;
  return img;
}

// Atajo para buscar elementos de la página por su id
const $ = (id) => document.getElementById(id);

// ---------- 2. Salas: crear y unirse ----------
function codigoAleatorio() {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let codigo = "";
  for (let i = 0; i < 6; i++) codigo += letras[Math.floor(Math.random() * letras.length)];
  return codigo;
}

// Servidores que ayudan a que dos teléfonos se encuentren aunque estén en redes distintas
// (STUN = "¿cuál es mi dirección?", TURN = "puente" cuando la conexión directa no se puede)
const OPCIONES_PEER = {
  config: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
      { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
      { urls: "turn:openrelay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" }
    ]
  }
};

// Si el teléfono se va a otra app (por ejemplo WhatsApp para mandar el código),
// la sala se "duerme". Esto la despierta sola.
function mantenerViva(p) {
  p.on("disconnected", () => { if (!p.destroyed) setTimeout(() => p.reconnect(), 500); });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && p.disconnected && !p.destroyed) p.reconnect();
  });
}

function crearSala() {
  const codigo = codigoAleatorio();
  $("estadoMenu").textContent = "Creando sala...";
  peer = new Peer(PREFIJO + codigo, OPCIONES_PEER);
  mantenerViva(peer);
  peer.on("open", () => {
    miColor = "w"; // quien crea la sala juega con blancas
    mostrarPartida(codigo);
    ponerEstado("Comparte el código " + codigo + " y espera a tu rival...");
  });
  peer.on("connection", (c) => {
    if (conexion) { c.close(); return; } // la sala ya está llena
    prepararConexion(c);
  });
  peer.on("error", (e) => {
    if (e.type === "unavailable-id") { peer.destroy(); crearSala(); return; } // código repetido: hace otro
    if (e.type === "network" || e.type === "server-error" || e.type === "socket-error") return; // se reconecta solo
    $("estadoMenu").textContent = "Error: " + e.type + ". Intenta otra vez.";
  });
}

function unirseSala() {
  // limpia el código: quita espacios y signos, y pasa a mayúsculas
  const codigo = $("codigoInput").value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(-6);
  if (codigo.length !== 6) { $("estadoMenu").textContent = "El código tiene 6 letras."; return; }
  $("estadoMenu").textContent = "Conectando...";
  if (peer) peer.destroy();
  conexion = null;
  peer = new Peer(OPCIONES_PEER);
  // si en 20 segundos no conecta, avisamos en vez de quedarnos esperando para siempre
  const espera = setTimeout(() => {
    if (!conexion || !conexion.open) {
      $("estadoMenu").textContent = "No se pudo conectar. Pide a tu amigo que deje abierta la página con la sala y toca Unirse otra vez.";
      peer.destroy();
    }
  }, 20000);
  peer.on("open", () => {
    const c = peer.connect(PREFIJO + codigo, { reliable: true });
    c.on("open", () => clearTimeout(espera));
    miColor = "b"; // quien se une juega con negras
    prepararConexion(c, codigo);
  });
  peer.on("error", (e) => {
    clearTimeout(espera);
    $("estadoMenu").textContent = e.type === "peer-unavailable"
      ? "No encuentro esa sala. Revisa el código y que tu amigo tenga la página abierta."
      : "Error: " + e.type + ". Toca Unirse otra vez.";
  });
}

function prepararConexion(c, codigo) {
  conexion = c;
  conexion.on("open", () => {
    if (codigo) mostrarPartida(codigo);
    ponerEstado("¡Rival conectado! " + textoTurno());
    dibujarTablero();
  });
  conexion.on("data", recibirMensaje);
  conexion.on("close", () => ponerEstado("Tu rival se desconectó."));
}

// ---------- 3. Mensajes entre los dos jugadores ----------
function enviar(mensaje) {
  if (conexion && conexion.open) conexion.send(mensaje);
}

function recibirMensaje(m) {
  if (m.tipo === "jugada") {
    juego.move(m.jugada);
    seleccion = null;
    despuesDeJugar();
  } else if (m.tipo === "rendicion") {
    terminar("Tu rival se rindió. ¡Ganaste! 🏆");
  } else if (m.tipo === "revancha") {
    nuevaPartida(false);
  }
}

// ---------- 4. Dibujar el tablero ----------
function dibujarTablero() {
  const tablero = $("tablero");
  tablero.innerHTML = "";
  const filas = miColor === "b" ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1];
  const columnas = miColor === "b" ? "hgfedcba" : "abcdefgh";
  const posibles = seleccion ? juego.moves({ square: seleccion, verbose: true }).map(m => m.to) : [];
  const historial = juego.history({ verbose: true });
  const ultima = historial[historial.length - 1];

  for (const fila of filas) {
    for (const col of columnas) {
      const nombre = col + fila;              // por ejemplo "e4"
      const div = document.createElement("div");
      const esClara = ("abcdefgh".indexOf(col) + fila) % 2 === 1;
      div.className = "casilla " + (esClara ? "clara" : "oscura");

      const pieza = juego.get(nombre);
      if (pieza) {
        div.appendChild(imagenPieza(pieza.color, pieza.type));
        div.classList.add(pieza.color === "w" ? "pieza-blanca" : "pieza-negra");
        if (pieza.type === "k" && pieza.color === juego.turn() && juego.inCheck()) div.classList.add("jaque");
      }
      if (nombre === seleccion) div.classList.add("seleccionada");
      if (posibles.includes(nombre)) div.classList.add("posible");
      if (ultima && (ultima.from === nombre || ultima.to === nombre)) div.classList.add("ultima");

      div.addEventListener("click", () => tocarCasilla(nombre));
      tablero.appendChild(div);
    }
  }
}

// ---------- 5. Cuando el jugador toca una casilla ----------
function tocarCasilla(nombre) {
  if (terminada || !conexion || !conexion.open) return;
  if (juego.turn() !== miColor) return; // no es tu turno

  const pieza = juego.get(nombre);
  if (seleccion) {
    const jugadas = juego.moves({ square: seleccion, verbose: true }).filter(m => m.to === nombre);
    if (jugadas.length > 0) {
      if (jugadas[0].promotion) pedirPromocion(seleccion, nombre);
      else hacerJugada({ from: seleccion, to: nombre });
      return;
    }
  }
  seleccion = pieza && pieza.color === miColor ? nombre : null;
  dibujarTablero();
}

function hacerJugada(jugada) {
  juego.move(jugada);
  enviar({ tipo: "jugada", jugada });
  seleccion = null;
  despuesDeJugar();
}

function pedirPromocion(desde, hasta) {
  const caja = $("opcionesPromocion");
  caja.innerHTML = "";
  for (const tipo of ["q", "r", "b", "n"]) {
    const b = document.createElement("button");
    b.appendChild(imagenPieza(miColor, tipo));
    b.onclick = () => { $("promocion").classList.add("oculto"); hacerJugada({ from: desde, to: hasta, promotion: tipo }); };
    caja.appendChild(b);
  }
  $("promocion").classList.remove("oculto");
}

// ---------- 6. Revisar si la partida terminó ----------
function despuesDeJugar() {
  sonidoDeJugada();
  dibujarTablero();
  actualizarHistorial();
  if (juego.isCheckmate()) {
    const gane = juego.turn() !== miColor;
    terminar(gane ? "¡Jaque mate! Ganaste 🏆" : "Jaque mate. Perdiste esta vez.");
  } else if (juego.isDraw()) {
    terminar("Empate 🤝");
  } else {
    ponerEstado((juego.inCheck() ? "¡Jaque! " : "") + textoTurno());
  }
}

function terminar(texto) {
  terminada = true;
  ponerEstado(texto);
  $("btnRevancha").classList.remove("oculto");
  $("btnRendirse").classList.add("oculto");
}

function nuevaPartida(avisar) {
  juego.reset();
  terminada = false;
  seleccion = null;
  miColor = miColor === "w" ? "b" : "w"; // en la revancha se cambian los colores
  $("miColor").textContent = miColor === "w" ? "Blancas" : "Negras";
  $("btnRevancha").classList.add("oculto");
  $("btnRendirse").classList.remove("oculto");
  if (avisar) enviar({ tipo: "revancha" });
  despuesDeJugar();
}

// ---------- 7. Ayudantes ----------
function textoTurno() {
  return juego.turn() === miColor ? "Te toca mover." : "Turno de tu rival...";
}
function ponerEstado(t) { $("estado").textContent = t; }

function actualizarHistorial() {
  const lista = $("historial");
  lista.innerHTML = "";
  const jugadas = juego.history();
  for (let i = 0; i < jugadas.length; i += 2) {
    const li = document.createElement("li");
    li.textContent = jugadas[i] + (jugadas[i + 1] ? "  " + jugadas[i + 1] : "");
    lista.appendChild(li);
  }
}

function mostrarPartida(codigo) {
  $("menu").classList.add("oculto");
  $("partida").classList.remove("oculto");
  $("codigoSala").textContent = codigo;
  $("miColor").textContent = miColor === "w" ? "Blancas" : "Negras";
  dibujarTablero();
}

// ---------- 8. Conectar los botones ----------
$("btnCrear").onclick = crearSala;
$("btnUnirse").onclick = unirseSala;
$("codigoInput").addEventListener("keydown", (e) => { if (e.key === "Enter") unirseSala(); });
$("btnCopiar").onclick = () => navigator.clipboard?.writeText($("codigoSala").textContent);
$("btnRendirse").onclick = () => {
  if (terminada || !conexion) return;
  enviar({ tipo: "rendicion" });
  terminar("Te rendiste. ¡La próxima será!");
};
$("btnRevancha").onclick = () => nuevaPartida(true);
