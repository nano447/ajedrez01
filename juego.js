// JavaScript = el cerebro de la página: hace que las cosas pasen
// chess.js sabe todas las reglas del ajedrez (jaque, enroque, captura al paso...)
import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";
import mqtt from "https://cdn.jsdelivr.net/npm/mqtt@5/dist/mqtt.esm.js";

// ---------- 1. Variables: cajitas donde guardamos información ----------
const juego = new Chess();      // la partida
let miColor = null;             // "w" (blancas) o "b" (negras)
let seleccion = null;           // casilla que el jugador tocó
let terminada = false;
const PREFIJO = "ajedrez-maximo-"; // para que nuestros códigos no choquen con otros

// Dibujos de las piezas: imágenes 2D (estilo "cburnett", el de Lichess)
const DIBUJOS = { p: "♟", r: "♜", n: "♞", b: "♝", q: "♛", k: "♚" };
const RUTA_PIEZAS = "https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/cburnett/";
// Sonidos de ajedrez reales (los de Lichess): mover, capturar, jaque y fin
const RUTA_SONIDOS = "https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/sound/standard/";
// Usamos el "mezclador" del navegador (Web Audio) para poder subir el volumen más de 100%
const VOLUMEN = 2.5; // 1 = normal, 2.5 = más del doble de fuerte
let audio = null;
const SONIDOS = {};
function prepararAudio() {
  if (audio) { if (audio.state === "suspended") audio.resume(); return; }
  audio = new (window.AudioContext || window.webkitAudioContext)();
  for (const s of ["Move", "Capture", "Check", "GenericNotify"]) {
    fetch(RUTA_SONIDOS + s + ".mp3")
      .then(r => r.arrayBuffer())
      .then(b => audio.decodeAudioData(b))
      .then(buf => { SONIDOS[s] = buf; })
      .catch(() => {});
  }
}
// el teléfono solo deja sonar audio después de que tocas la pantalla
document.addEventListener("pointerdown", prepararAudio);
function sonar(nombre) {
  if (!audio || !SONIDOS[nombre]) return;
  const fuente = audio.createBufferSource();
  fuente.buffer = SONIDOS[nombre];
  const volumen = audio.createGain();
  volumen.gain.value = VOLUMEN;
  fuente.connect(volumen).connect(audio.destination);
  fuente.start();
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

// ---------- Conexión entre los dos teléfonos ----------
// Usamos un "cartero" en internet (un servidor MQTT gratis). Cada sala es un buzón:
// los dos jugadores dejan y leen mensajes en el buzón "ajedrez-maximo/CODIGO".
// Funciona con WiFi o con datos, y si sales a WhatsApp y vuelves, se reconecta solo.
const BROKER = "wss://broker.emqx.io:8084/mqtt";
const miId = Math.random().toString(36).slice(2, 10); // mi nombre secreto en la sala
let cliente = null;    // la conexión con el cartero
let buzon = null;      // el tema/buzón de la sala
let rival = null;      // el nombre secreto de mi rival
let codigoActual = null;

function conectarBuzon(codigo, alConectar) {
  if (cliente) cliente.end(true);
  codigoActual = codigo;
  buzon = "ajedrez-maximo/" + codigo;
  cliente = mqtt.connect(BROKER, { clientId: "ajz_" + miId, reconnectPeriod: 2000, connectTimeout: 10000, clean: true });
  let primera = true;
  cliente.on("connect", () => {
    cliente.subscribe(buzon, { qos: 1 }, () => {
      if (primera) { primera = false; alConectar(); }
      else if (rival) enviar({ tipo: "sync?" }); // volví: pido cómo va la partida
    });
  });
  cliente.on("message", (tema, datos) => {
    let m; try { m = JSON.parse(datos.toString()); } catch { return; }
    if (m.de === miId) return;               // mi propio mensaje
    if (m.para && m.para !== miId) return;   // era para otra persona
    recibirMensaje(m);
  });
  cliente.on("error", () => {});
}

function enviar(mensaje) {
  if (cliente && buzon) cliente.publish(buzon, JSON.stringify({ ...mensaje, de: miId }), { qos: 1 });
}

// al volver a la app, pedimos la partida por si nos perdimos una jugada
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && rival && cliente && cliente.connected) enviar({ tipo: "sync?" });
});

function crearSala() {
  const codigo = codigoAleatorio();
  $("estadoMenu").textContent = "Creando sala...";
  miColor = "w"; // quien crea la sala juega con blancas
  rival = null;
  conectarBuzon(codigo, () => {
    mostrarPartida(codigo);
    ponerEstado("Comparte el código " + codigo + " y espera a tu rival...");
  });
}

function unirseSala() {
  // limpia el código: quita espacios y signos, y pasa a mayúsculas
  const codigo = $("codigoInput").value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(-6);
  if (codigo.length !== 6) { $("estadoMenu").textContent = "El código tiene 6 letras."; return; }
  $("estadoMenu").textContent = "Conectando...";
  rival = null;
  miColor = null;
  conectarBuzon(codigo, () => {
    enviar({ tipo: "hola" });
    // si en 10 segundos nadie contesta, la sala no está abierta
    setTimeout(() => {
      if (!rival) $("estadoMenu").textContent = "No encuentro esa sala. Revisa el código y que tu amigo tenga la sala abierta.";
    }, 10000);
  });
}

function recibirMensaje(m) {
  // --- mensajes para entrar a la sala ---
  if (m.tipo === "hola") {
    if (miColor !== "w" && !rival) return;           // solo contesta quien creó la sala
    if (rival && rival !== m.de) { enviar({ tipo: "llena", para: m.de }); return; }
    rival = m.de;
    enviar({ tipo: "bienvenido", para: m.de, pgn: juego.pgn(), colorRival: miColor === "w" ? "b" : "w" });
    ponerEstado("¡Rival conectado! " + textoTurno());
    dibujarTablero();
    return;
  }
  if (m.tipo === "bienvenido") {
    if (rival) return;
    rival = m.de;
    miColor = m.colorRival;
    if (m.pgn) { try { juego.loadPgn(m.pgn); } catch {} }
    mostrarPartida(codigoActual);
    ponerEstado("¡Conectado! " + textoTurno());
    actualizarHistorial();
    return;
  }
  if (m.tipo === "llena") { $("estadoMenu").textContent = "Esa sala ya tiene dos jugadores."; return; }

  // --- de aquí en adelante, solo escuchamos a nuestro rival ---
  if (m.de !== rival) return;
  if (m.tipo === "sync?") {
    enviar({ tipo: "sync", pgn: juego.pgn() });
  } else if (m.tipo === "sync") {
    const otro = new Chess();
    try { otro.loadPgn(m.pgn || ""); } catch { return; }
    if (otro.history().length > juego.history().length) {
      juego.loadPgn(m.pgn);
      seleccion = null;
      despuesDeJugar();
    }
  } else if (m.tipo === "jugada") {
    try { juego.move(m.jugada); } catch { return; } // si llega repetida, la ignoramos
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
  if (terminada || !rival) return;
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
  document.body.classList.add("partida-activa"); // esconde el logo grande para que quepa el tablero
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
  if (terminada || !rival) return;
  enviar({ tipo: "rendicion" });
  terminar("Te rendiste. ¡La próxima será!");
};
$("btnRevancha").onclick = () => nuevaPartida(true);
