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

const SIMBOLOS = { wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙", bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟" };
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

// ---------- Idiomas: cada texto de la app en 10 idiomas ----------
const TEXTOS = {
  es: { nombre: "Español", sub: "Juega en línea con un amigo o contra el robot.", crear: "♟️ Crear sala", paso1: "Crea la sala", paso2: "Manda el código", paso3: "¡A jugar!", novato: "Novato", intermedio: "Intermedio", dificil: "Difícil", idioma: "Idioma", sala: "Sala", copiar: "Copiar", eres: "Eres", rendirse: "Rendirse", revancha: "Revancha", jugadas: "Jugadas", menu: "Menú", promocion: "¿En qué se convierte tu peón?", blancas: "Blancas", negras: "Negras", creando: "Creando sala...", comparte: "Comparte el código {c} y espera a tu rival...", codigo6: "El código tiene 6 letras.", conectando: "Conectando...", noSala: "No encuentro esa sala. Revisa el código y que tu amigo tenga la sala abierta.", rivalConectado: "¡Rival conectado!", conectado: "¡Conectado!", llena: "Esa sala ya tiene dos jugadores.", rivalRindio: "Tu rival se rindió. ¡Ganaste! 🏆", mateGano: "¡Jaque mate! Ganaste 🏆", matePerdio: "Jaque mate. Perdiste esta vez.", empate: "Empate 🤝", jaque: "¡Jaque!", teToca: "Te toca mover.", turnoRival: "Turno de tu rival...", teRendiste: "Te rendiste. ¡La próxima será!", rival: "Rival", robot: "Robot", pensando: "El robot está pensando...", cargandoRobot: "Despertando al robot...", ganaste: "¡GANASTE!", perdiste: "Perdiste", tablas: "¡TABLAS!", porMate: "por jaque mate", rivalSeRindio: "tu rival se rindió", teRendisteSub: "te rendiste", ahogado: "por rey ahogado", repeticion: "por repetición", material: "por material insuficiente", regla50: "por la regla de 50 jugadas", girar: "Girar", amigo: "Jugar con un amigo", amigoSub: "Mándale una invitación por WhatsApp", robotSub: "Practica cuando quieras", robotTitulo: "Jugar contra el robot", eligeNivel: "Elige el nivel", atras: "‹ Atrás", invitar: "Invitar a un amigo", notaCrear: "Te damos un enlace para mandárselo. Tú juegas con blancas.", oUnete: "o escribe su código", unirse: "Entrar", esperando: "Esperando a tu amigo...", esperaNota: "Mándale la invitación. Cuando la abra, empieza la partida.", compartir: "📤 Enviar invitación", copiarEnlace: "Copiar enlace", copiado: "¡Copiado!", cancelar: "Cancelar", invitaTexto: "¡Juguemos ajedrez! Entra aquí:", tu: "Tú", seguro: "¿Seguro?", deshacer: "Deshacer", imposible: "Imposible" },
  en: { nombre: "English", sub: "Play online with a friend or against the bot.", crear: "♟️ Create room", paso1: "Create the room", paso2: "Send the code", paso3: "Play!", novato: "Beginner", intermedio: "Intermediate", dificil: "Hard", idioma: "Language", sala: "Room", copiar: "Copy", eres: "You are", rendirse: "Resign", revancha: "Rematch", jugadas: "Moves", menu: "Menu", promocion: "What should your pawn become?", blancas: "White", negras: "Black", creando: "Creating room...", comparte: "Share the code {c} and wait for your opponent...", codigo6: "The code has 6 characters.", conectando: "Connecting...", noSala: "Can't find that room. Check the code and that your friend has the room open.", rivalConectado: "Opponent connected!", conectado: "Connected!", llena: "That room already has two players.", rivalRindio: "Your opponent resigned. You win! 🏆", mateGano: "Checkmate! You win 🏆", matePerdio: "Checkmate. You lost this time.", empate: "Draw 🤝", jaque: "Check!", teToca: "Your move.", turnoRival: "Opponent's turn...", teRendiste: "You resigned. Next time!", rival: "Opponent", robot: "Bot", pensando: "The bot is thinking...", cargandoRobot: "Waking up the bot...", ganaste: "YOU WIN!", perdiste: "You lost", tablas: "DRAW!", porMate: "by checkmate", rivalSeRindio: "your opponent resigned", teRendisteSub: "you resigned", ahogado: "by stalemate", repeticion: "by repetition", material: "by insufficient material", regla50: "by the 50-move rule", girar: "Flip", amigo: "Play a friend", amigoSub: "Send them an invite on WhatsApp", robotSub: "Practice anytime", robotTitulo: "Play the bot", eligeNivel: "Choose a level", atras: "‹ Back", invitar: "Invite a friend", notaCrear: "You get a link to send them. You play white.", oUnete: "or type their code", unirse: "Join", esperando: "Waiting for your friend...", esperaNota: "Send the invite. The game starts when they open it.", compartir: "📤 Send invite", copiarEnlace: "Copy link", copiado: "Copied!", cancelar: "Cancel", invitaTexto: "Let's play chess! Join here:", tu: "You", seguro: "Sure?", deshacer: "Undo", imposible: "Impossible" },
  pt: { nombre: "Português", sub: "Jogue online com um amigo ou contra o robô.", crear: "♟️ Criar sala", paso1: "Crie a sala", paso2: "Envie o código", paso3: "Jogue!", novato: "Iniciante", intermedio: "Intermediário", dificil: "Difícil", idioma: "Idioma", sala: "Sala", copiar: "Copiar", eres: "Você é", rendirse: "Desistir", revancha: "Revanche", jugadas: "Lances", menu: "Menu", promocion: "Em que seu peão se transforma?", blancas: "Brancas", negras: "Pretas", creando: "Criando sala...", comparte: "Compartilhe o código {c} e espere seu adversário...", codigo6: "O código tem 6 caracteres.", conectando: "Conectando...", noSala: "Não encontrei essa sala. Confira o código e se seu amigo está com a sala aberta.", rivalConectado: "Adversário conectado!", conectado: "Conectado!", llena: "Essa sala já tem dois jogadores.", rivalRindio: "Seu adversário desistiu. Você venceu! 🏆", mateGano: "Xeque-mate! Você venceu 🏆", matePerdio: "Xeque-mate. Você perdeu desta vez.", empate: "Empate 🤝", jaque: "Xeque!", teToca: "Sua vez.", turnoRival: "Vez do adversário...", teRendiste: "Você desistiu. Na próxima!", rival: "Adversário", robot: "Robô", pensando: "O robô está pensando...", cargandoRobot: "Acordando o robô...", ganaste: "VOCÊ VENCEU!", perdiste: "Você perdeu", tablas: "EMPATE!", porMate: "por xeque-mate", rivalSeRindio: "seu adversário desistiu", teRendisteSub: "você desistiu", ahogado: "por afogamento", repeticion: "por repetição", material: "por material insuficiente", regla50: "pela regra dos 50 lances", girar: "Girar", amigo: "Jogar com um amigo", amigoSub: "Mande um convite pelo WhatsApp", robotSub: "Treine quando quiser", robotTitulo: "Jogar contra o robô", eligeNivel: "Escolha o nível", atras: "‹ Voltar", invitar: "Convidar um amigo", notaCrear: "Você recebe um link para enviar. Você joga de brancas.", oUnete: "ou digite o código", unirse: "Entrar", esperando: "Esperando seu amigo...", esperaNota: "Envie o convite. A partida começa quando ele abrir.", compartir: "📤 Enviar convite", copiarEnlace: "Copiar link", copiado: "Copiado!", cancelar: "Cancelar", invitaTexto: "Vamos jogar xadrez! Entre aqui:", tu: "Você", seguro: "Certeza?", deshacer: "Desfazer", imposible: "Impossível" },
  fr: { nombre: "Français", sub: "Joue en ligne avec un ami ou contre le robot.", crear: "♟️ Créer une salle", paso1: "Crée la salle", paso2: "Envoie le code", paso3: "Joue !", novato: "Débutant", intermedio: "Intermédiaire", dificil: "Difficile", idioma: "Langue", sala: "Salle", copiar: "Copier", eres: "Tu es", rendirse: "Abandonner", revancha: "Revanche", jugadas: "Coups", menu: "Menu", promocion: "En quoi se transforme ton pion ?", blancas: "Blancs", negras: "Noirs", creando: "Création de la salle...", comparte: "Partage le code {c} et attends ton adversaire...", codigo6: "Le code a 6 caractères.", conectando: "Connexion...", noSala: "Salle introuvable. Vérifie le code et que ton ami a la salle ouverte.", rivalConectado: "Adversaire connecté !", conectado: "Connecté !", llena: "Cette salle a déjà deux joueurs.", rivalRindio: "Ton adversaire a abandonné. Tu as gagné ! 🏆", mateGano: "Échec et mat ! Tu as gagné 🏆", matePerdio: "Échec et mat. Tu as perdu cette fois.", empate: "Nulle 🤝", jaque: "Échec !", teToca: "À toi de jouer.", turnoRival: "Au tour de l'adversaire...", teRendiste: "Tu as abandonné. La prochaine fois !", rival: "Adversaire", robot: "Robot", pensando: "Le robot réfléchit...", cargandoRobot: "Le robot se réveille...", ganaste: "TU AS GAGNÉ !", perdiste: "Tu as perdu", tablas: "NULLE !", porMate: "par échec et mat", rivalSeRindio: "ton adversaire a abandonné", teRendisteSub: "tu as abandonné", ahogado: "par pat", repeticion: "par répétition", material: "par matériel insuffisant", regla50: "par la règle des 50 coups", girar: "Tourner", amigo: "Jouer avec un ami", amigoSub: "Envoie-lui une invitation sur WhatsApp", robotSub: "Entraîne-toi quand tu veux", robotTitulo: "Jouer contre le robot", eligeNivel: "Choisis le niveau", atras: "‹ Retour", invitar: "Inviter un ami", notaCrear: "Tu reçois un lien à lui envoyer. Tu joues les blancs.", oUnete: "ou tape son code", unirse: "Entrer", esperando: "En attente de ton ami...", esperaNota: "Envoie l'invitation. La partie commence quand il l'ouvre.", compartir: "📤 Envoyer l'invitation", copiarEnlace: "Copier le lien", copiado: "Copié !", cancelar: "Annuler", invitaTexto: "On joue aux échecs ? Entre ici :", tu: "Toi", seguro: "Sûr ?", deshacer: "Annuler", imposible: "Impossible" },
  de: { nombre: "Deutsch", sub: "Spiele online mit einem Freund oder gegen den Bot.", crear: "♟️ Raum erstellen", paso1: "Raum erstellen", paso2: "Code senden", paso3: "Spielen!", novato: "Anfänger", intermedio: "Mittel", dificil: "Schwer", idioma: "Sprache", sala: "Raum", copiar: "Kopieren", eres: "Du bist", rendirse: "Aufgeben", revancha: "Revanche", jugadas: "Züge", menu: "Menü", promocion: "Wozu wird dein Bauer?", blancas: "Weiß", negras: "Schwarz", creando: "Raum wird erstellt...", comparte: "Teile den Code {c} und warte auf deinen Gegner...", codigo6: "Der Code hat 6 Zeichen.", conectando: "Verbinde...", noSala: "Raum nicht gefunden. Prüfe den Code und ob dein Freund den Raum offen hat.", rivalConectado: "Gegner verbunden!", conectado: "Verbunden!", llena: "Dieser Raum hat schon zwei Spieler.", rivalRindio: "Dein Gegner hat aufgegeben. Du gewinnst! 🏆", mateGano: "Schachmatt! Du gewinnst 🏆", matePerdio: "Schachmatt. Diesmal verloren.", empate: "Remis 🤝", jaque: "Schach!", teToca: "Du bist dran.", turnoRival: "Gegner ist dran...", teRendiste: "Du hast aufgegeben. Nächstes Mal!", rival: "Gegner", robot: "Bot", pensando: "Der Bot denkt nach...", cargandoRobot: "Bot wird geweckt...", ganaste: "GEWONNEN!", perdiste: "Verloren", tablas: "REMIS!", porMate: "durch Schachmatt", rivalSeRindio: "dein Gegner hat aufgegeben", teRendisteSub: "du hast aufgegeben", ahogado: "durch Patt", repeticion: "durch Wiederholung", material: "durch ungenügendes Material", regla50: "durch die 50-Züge-Regel", girar: "Drehen", amigo: "Mit Freund spielen", amigoSub: "Schick eine Einladung per WhatsApp", robotSub: "Übe, wann du willst", robotTitulo: "Gegen den Bot spielen", eligeNivel: "Wähle die Stufe", atras: "‹ Zurück", invitar: "Freund einladen", notaCrear: "Du bekommst einen Link zum Senden. Du spielst Weiß.", oUnete: "oder Code eingeben", unirse: "Beitreten", esperando: "Warte auf deinen Freund...", esperaNota: "Schick die Einladung. Das Spiel startet, wenn er sie öffnet.", compartir: "📤 Einladung senden", copiarEnlace: "Link kopieren", copiado: "Kopiert!", cancelar: "Abbrechen", invitaTexto: "Lass uns Schach spielen! Hier beitreten:", tu: "Du", seguro: "Sicher?", deshacer: "Zurück", imposible: "Unmöglich" },
  it: { nombre: "Italiano", sub: "Gioca online con un amico o contro il robot.", crear: "♟️ Crea stanza", paso1: "Crea la stanza", paso2: "Invia il codice", paso3: "Gioca!", novato: "Principiante", intermedio: "Intermedio", dificil: "Difficile", idioma: "Lingua", sala: "Stanza", copiar: "Copia", eres: "Sei", rendirse: "Abbandona", revancha: "Rivincita", jugadas: "Mosse", menu: "Menu", promocion: "In cosa si trasforma il tuo pedone?", blancas: "Bianco", negras: "Nero", creando: "Creazione stanza...", comparte: "Condividi il codice {c} e aspetta il tuo avversario...", codigo6: "Il codice ha 6 caratteri.", conectando: "Connessione...", noSala: "Stanza non trovata. Controlla il codice e che il tuo amico abbia la stanza aperta.", rivalConectado: "Avversario connesso!", conectado: "Connesso!", llena: "Questa stanza ha già due giocatori.", rivalRindio: "Il tuo avversario ha abbandonato. Hai vinto! 🏆", mateGano: "Scacco matto! Hai vinto 🏆", matePerdio: "Scacco matto. Hai perso questa volta.", empate: "Patta 🤝", jaque: "Scacco!", teToca: "Tocca a te.", turnoRival: "Turno dell'avversario...", teRendiste: "Hai abbandonato. Alla prossima!", rival: "Avversario", robot: "Robot", pensando: "Il robot sta pensando...", cargandoRobot: "Sveglio il robot...", ganaste: "HAI VINTO!", perdiste: "Hai perso", tablas: "PATTA!", porMate: "per scacco matto", rivalSeRindio: "il tuo avversario ha abbandonato", teRendisteSub: "hai abbandonato", ahogado: "per stallo", repeticion: "per ripetizione", material: "per materiale insufficiente", regla50: "per la regola delle 50 mosse", girar: "Ruota", amigo: "Gioca con un amico", amigoSub: "Mandagli un invito su WhatsApp", robotSub: "Allenati quando vuoi", robotTitulo: "Gioca contro il robot", eligeNivel: "Scegli il livello", atras: "‹ Indietro", invitar: "Invita un amico", notaCrear: "Ricevi un link da mandargli. Giochi con il bianco.", oUnete: "o scrivi il suo codice", unirse: "Entra", esperando: "In attesa del tuo amico...", esperaNota: "Manda l'invito. La partita inizia quando lo apre.", compartir: "📤 Invia invito", copiarEnlace: "Copia link", copiado: "Copiato!", cancelar: "Annulla", invitaTexto: "Giochiamo a scacchi! Entra qui:", tu: "Tu", seguro: "Sicuro?", deshacer: "Annulla", imposible: "Impossibile" },
  ru: { nombre: "Русский", sub: "Играй онлайн с другом или против робота.", crear: "♟️ Создать комнату", paso1: "Создай комнату", paso2: "Отправь код", paso3: "Играй!", novato: "Новичок", intermedio: "Средний", dificil: "Сложный", idioma: "Язык", sala: "Комната", copiar: "Копировать", eres: "Ты", rendirse: "Сдаться", revancha: "Реванш", jugadas: "Ходы", menu: "Меню", promocion: "В кого превратится пешка?", blancas: "Белые", negras: "Чёрные", creando: "Создаём комнату...", comparte: "Отправь код {c} и жди соперника...", codigo6: "В коде 6 символов.", conectando: "Подключение...", noSala: "Комната не найдена. Проверь код и что у друга открыта комната.", rivalConectado: "Соперник подключился!", conectado: "Подключено!", llena: "В этой комнате уже два игрока.", rivalRindio: "Соперник сдался. Ты победил! 🏆", mateGano: "Мат! Ты победил 🏆", matePerdio: "Мат. В этот раз ты проиграл.", empate: "Ничья 🤝", jaque: "Шах!", teToca: "Твой ход.", turnoRival: "Ход соперника...", teRendiste: "Ты сдался. В следующий раз!", rival: "Соперник", robot: "Робот", pensando: "Робот думает...", cargandoRobot: "Будим робота...", ganaste: "ТЫ ПОБЕДИЛ!", perdiste: "Ты проиграл", tablas: "НИЧЬЯ!", porMate: "матом", rivalSeRindio: "соперник сдался", teRendisteSub: "ты сдался", ahogado: "пат", repeticion: "повторение позиции", material: "недостаточно материала", regla50: "правило 50 ходов", girar: "Повернуть", amigo: "Играть с другом", amigoSub: "Отправь приглашение в WhatsApp", robotSub: "Тренируйся когда хочешь", robotTitulo: "Играть с роботом", eligeNivel: "Выбери уровень", atras: "‹ Назад", invitar: "Пригласить друга", notaCrear: "Ты получишь ссылку для друга. Ты играешь белыми.", oUnete: "или введи его код", unirse: "Войти", esperando: "Ждём друга...", esperaNota: "Отправь приглашение. Игра начнётся, когда друг его откроет.", compartir: "📤 Отправить приглашение", copiarEnlace: "Копировать ссылку", copiado: "Скопировано!", cancelar: "Отмена", invitaTexto: "Сыграем в шахматы! Заходи:", tu: "Ты", seguro: "Точно?", deshacer: "Отменить", imposible: "Невозможный" },
  zh: { nombre: "中文", sub: "和朋友在线对弈，或挑战机器人。", crear: "♟️ 创建房间", paso1: "创建房间", paso2: "发送代码", paso3: "开始下棋！", novato: "新手", intermedio: "中级", dificil: "困难", idioma: "语言", sala: "房间", copiar: "复制", eres: "你是", rendirse: "认输", revancha: "再来一局", jugadas: "着法", menu: "菜单", promocion: "你的兵要升变成什么？", blancas: "白方", negras: "黑方", creando: "正在创建房间...", comparte: "分享代码 {c}，等待对手...", codigo6: "代码为 6 个字符。", conectando: "正在连接...", noSala: "找不到该房间。请检查代码，并确认朋友的房间已打开。", rivalConectado: "对手已连接！", conectado: "已连接！", llena: "该房间已有两名玩家。", rivalRindio: "对手认输了。你赢了！🏆", mateGano: "将死！你赢了 🏆", matePerdio: "被将死。这次输了。", empate: "和棋 🤝", jaque: "将军！", teToca: "轮到你走。", turnoRival: "对手回合...", teRendiste: "你认输了。下次加油！", rival: "对手", robot: "机器人", pensando: "机器人正在思考...", cargandoRobot: "正在唤醒机器人...", ganaste: "你赢了！", perdiste: "你输了", tablas: "和棋！", porMate: "将死", rivalSeRindio: "对手认输", teRendisteSub: "你认输了", ahogado: "逼和", repeticion: "重复局面", material: "子力不足", regla50: "五十步规则", girar: "翻转", amigo: "和朋友下棋", amigoSub: "通过 WhatsApp 发送邀请", robotSub: "随时练习", robotTitulo: "挑战机器人", eligeNivel: "选择难度", atras: "‹ 返回", invitar: "邀请朋友", notaCrear: "你会得到一个链接发给朋友。你执白棋。", oUnete: "或输入对方的代码", unirse: "加入", esperando: "等待朋友加入...", esperaNota: "发送邀请，朋友打开后对局开始。", compartir: "📤 发送邀请", copiarEnlace: "复制链接", copiado: "已复制！", cancelar: "取消", invitaTexto: "来下国际象棋吧！点这里加入：", tu: "你", seguro: "确定？", deshacer: "悔棋", imposible: "不可能" },
  hi: { nombre: "हिन्दी", sub: "दोस्त के साथ ऑनलाइन खेलें या रोबोट के खिलाफ।", crear: "♟️ कमरा बनाएँ", paso1: "कमरा बनाएँ", paso2: "कोड भेजें", paso3: "खेलें!", novato: "नौसिखिया", intermedio: "मध्यम", dificil: "कठिन", idioma: "भाषा", sala: "कमरा", copiar: "कॉपी", eres: "आप हैं", rendirse: "हार मानें", revancha: "फिर से खेलें", jugadas: "चालें", menu: "मेन्यू", promocion: "आपका प्यादा क्या बनेगा?", blancas: "सफ़ेद", negras: "काला", creando: "कमरा बन रहा है...", comparte: "कोड {c} भेजें और विरोधी का इंतज़ार करें...", codigo6: "कोड में 6 अक्षर हैं।", conectando: "जुड़ रहा है...", noSala: "कमरा नहीं मिला। कोड जाँचें और देखें कि दोस्त का कमरा खुला है।", rivalConectado: "विरोधी जुड़ गया!", conectado: "जुड़ गए!", llena: "इस कमरे में पहले से दो खिलाड़ी हैं।", rivalRindio: "विरोधी ने हार मान ली। आप जीते! 🏆", mateGano: "शह और मात! आप जीते 🏆", matePerdio: "शह और मात। इस बार आप हारे।", empate: "ड्रॉ 🤝", jaque: "शह!", teToca: "आपकी चाल।", turnoRival: "विरोधी की बारी...", teRendiste: "आपने हार मानी। अगली बार!", rival: "विरोधी", robot: "रोबोट", pensando: "रोबोट सोच रहा है...", cargandoRobot: "रोबोट जाग रहा है...", ganaste: "आप जीते!", perdiste: "आप हारे", tablas: "ड्रॉ!", porMate: "शह और मात से", rivalSeRindio: "विरोधी ने हार मानी", teRendisteSub: "आपने हार मानी", ahogado: "स्टेलमेट से", repeticion: "दोहराव से", material: "अपर्याप्त मोहरों से", regla50: "50 चालों के नियम से", girar: "घुमाएँ", amigo: "दोस्त के साथ खेलें", amigoSub: "WhatsApp पर न्योता भेजें", robotSub: "जब चाहें अभ्यास करें", robotTitulo: "रोबोट के खिलाफ खेलें", eligeNivel: "स्तर चुनें", atras: "‹ वापस", invitar: "दोस्त को बुलाएँ", notaCrear: "आपको भेजने के लिए लिंक मिलेगा। आप सफ़ेद से खेलेंगे।", oUnete: "या उसका कोड लिखें", unirse: "जुड़ें", esperando: "दोस्त का इंतज़ार...", esperaNota: "न्योता भेजें। दोस्त के खोलते ही खेल शुरू होगा।", compartir: "📤 न्योता भेजें", copiarEnlace: "लिंक कॉपी करें", copiado: "कॉपी हो गया!", cancelar: "रद्द करें", invitaTexto: "चलो शतरंज खेलें! यहाँ जुड़ो:", tu: "आप", seguro: "पक्का?", deshacer: "वापस लें", imposible: "असंभव" },
  ar: { nombre: "العربية", sub: "العب عبر الإنترنت مع صديق أو ضد الروبوت.", crear: "♟️ إنشاء غرفة", paso1: "أنشئ الغرفة", paso2: "أرسل الرمز", paso3: "العب!", novato: "مبتدئ", intermedio: "متوسط", dificil: "صعب", idioma: "اللغة", sala: "الغرفة", copiar: "نسخ", eres: "أنت", rendirse: "استسلام", revancha: "مباراة ثأرية", jugadas: "النقلات", menu: "القائمة", promocion: "إلى ماذا يتحول بيدقك؟", blancas: "الأبيض", negras: "الأسود", creando: "جارٍ إنشاء الغرفة...", comparte: "شارك الرمز {c} وانتظر خصمك...", codigo6: "الرمز من 6 خانات.", conectando: "جارٍ الاتصال...", noSala: "لم أجد هذه الغرفة. تحقق من الرمز وأن غرفة صديقك مفتوحة.", rivalConectado: "اتصل الخصم!", conectado: "تم الاتصال!", llena: "هذه الغرفة فيها لاعبان بالفعل.", rivalRindio: "استسلم خصمك. لقد فزت! 🏆", mateGano: "كش مات! لقد فزت 🏆", matePerdio: "كش مات. خسرت هذه المرة.", empate: "تعادل 🤝", jaque: "كش!", teToca: "دورك.", turnoRival: "دور الخصم...", teRendiste: "لقد استسلمت. في المرة القادمة!", rival: "الخصم", robot: "روبوت", pensando: "الروبوت يفكر...", cargandoRobot: "جارٍ إيقاظ الروبوت...", ganaste: "لقد فزت!", perdiste: "لقد خسرت", tablas: "تعادل!", porMate: "بكش مات", rivalSeRindio: "استسلم خصمك", teRendisteSub: "لقد استسلمت", ahogado: "بالجمود", repeticion: "بالتكرار", material: "لعدم كفاية القطع", regla50: "بقاعدة الخمسين نقلة", girar: "قلب", amigo: "العب مع صديق", amigoSub: "أرسل له دعوة على واتساب", robotSub: "تدرّب متى شئت", robotTitulo: "العب ضد الروبوت", eligeNivel: "اختر المستوى", atras: "‹ رجوع", invitar: "ادعُ صديقًا", notaCrear: "ستحصل على رابط لترسله. أنت تلعب بالأبيض.", oUnete: "أو اكتب رمزه", unirse: "دخول", esperando: "في انتظار صديقك...", esperaNota: "أرسل الدعوة. تبدأ المباراة عندما يفتحها.", compartir: "📤 أرسل الدعوة", copiarEnlace: "نسخ الرابط", copiado: "تم النسخ!", cancelar: "إلغاء", invitaTexto: "لنلعب الشطرنج! ادخل من هنا:", tu: "أنت", seguro: "متأكد؟", deshacer: "تراجع", imposible: "مستحيل" }
};
let idioma = (() => {
  try { const g = localStorage.getItem("idioma"); if (g && TEXTOS[g]) return g; } catch {}
  const n = (navigator.language || "es").slice(0, 2);
  return TEXTOS[n] ? n : "es";
})();
// t("clave") devuelve el texto en el idioma elegido
function t(clave, vars = {}) {
  let s = (TEXTOS[idioma] && TEXTOS[idioma][clave]) || TEXTOS.es[clave] || clave;
  for (const k in vars) s = s.replace("{" + k + "}", vars[k]);
  return s;
}
// pone los textos en todos los elementos que tienen data-t="clave"
function traducirPagina() {
  document.documentElement.lang = idioma;
  document.documentElement.dir = idioma === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-t]").forEach(el => { el.textContent = t(el.dataset.t); });
  if (miColor) $("miColor").textContent = miColor === "w" ? t("blancas") : t("negras");
}

// ---------- Robot: Stockfish, uno de los motores de ajedrez más fuertes del mundo ----------
// Corre dentro de tu teléfono en un "trabajador" aparte, así la página no se congela.
// Stockfish 19 "lite" (1.9 MB, rapidísimo en el teléfono). Si no carga, usamos el viejo Stockfish 10.
const SF19_JS = "https://unpkg.com/stockfish@19.0.2/bin/stockfish-19-lite-single.js";
const SF19_WASM = "https://unpkg.com/stockfish@19.0.2/bin/stockfish-19-lite-single.wasm";
const URL_STOCKFISH = "https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js";
const NIVELES = {
  novato:     { skill: 0,  profundidad: 1,  azar: 0.35 }, // a veces juega una jugada al azar
  intermedio: { skill: 8,  profundidad: 6,  azar: 0 },
  dificil:    { skill: 12, elo: 1800, profundidad: 12, azar: 0, tiempo: 1500 }, // como un jugador de 1800 de rating
  imposible:  { skill: 20, profundidad: 14, azar: 0, tiempo: 2500 } // toda la fuerza de Stockfish
};
let modoRobot = null;   // null = contra persona; si no, "novato" | "intermedio" | "dificil" | "imposible"
let motor = null;
let motorListo = false;
let pidiendo = null;     // función que recibe la jugada del motor
let turnoId = 0;         // sube cada vez que cambia la partida: así ignoramos respuestas viejas
function pararMotor() {
  turnoId++;
  pidiendo = null;
  if (motor) { motor.postMessage("stop"); motor.postMessage("ucinewgame"); }
}

function crearMotor(viejo = false) {
  if (motor) return;
  try {
    const codigo = 'importScripts("' + (viejo ? URL_STOCKFISH : SF19_JS) + '");';
    let url = URL.createObjectURL(new Blob([codigo], { type: "application/javascript" }));
    if (!viejo) url += "#" + encodeURIComponent(SF19_WASM); // le dice dónde está su archivo .wasm
    const w = new Worker(url);
    motor = w;
    motorListo = false;
    w.onmessage = (e) => {
      const linea = typeof e.data === "string" ? e.data : "";
      if (linea === "uciok" || linea === "readyok") motorListo = true;
      if (linea.startsWith("bestmove") && pidiendo) {
        const uci = linea.split(" ")[1];
        const f = pidiendo; pidiendo = null; f(uci);
      }
    };
    const cambiarAlViejo = () => { if (motor === w) { w.terminate(); motor = null; if (!viejo) crearMotor(true); } };
    w.onerror = cambiarAlViejo;
    if (!viejo) setTimeout(() => { if (motor === w && !motorListo) cambiarAlViejo(); }, 8000); // si no despierta en 8 s
    w.postMessage("uci");
    w.postMessage("isready");
  } catch { motor = null; if (!viejo) crearMotor(true); }
}

// Plan B: si Stockfish no carga, un robot sencillo que busca la mejor captura
const VALOR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function jugadaSencilla() {
  const js = juego.moves({ verbose: true });
  let mejor = js[Math.floor(Math.random() * js.length)], puntos = -99;
  for (const m of js) {
    const p = (m.captured ? VALOR[m.captured] : 0) + (m.san.includes("#") ? 100 : 0) + Math.random() * 0.5;
    if (p > puntos) { puntos = p; mejor = m; }
  }
  return mejor;
}

function turnoDelRobot() {
  if (!modoRobot || terminada || juego.turn() === miColor) return;
  ponerEstado(t("pensando"));
  const nivel = NIVELES[modoRobot];
  const miTurno = ++turnoId;
  const jugar = (m) => {
    if (miTurno !== turnoId || terminada || juego.turn() === miColor) return;
    try { juego.move(m); } catch { juego.move(jugadaSencilla()); }
    seleccion = null;
    despuesDeJugar();
  };
  const todas = juego.moves({ verbose: true });
  if (Math.random() < nivel.azar) { // el novato a veces se equivoca a propósito
    setTimeout(() => jugar(todas[Math.floor(Math.random() * todas.length)]), 600);
    return;
  }
  if (!motor) { setTimeout(() => jugar(jugadaSencilla()), 600); return; }
  const respaldo = setTimeout(() => { if (miTurno === turnoId && pidiendo) { pidiendo = null; jugar(jugadaSencilla()); } }, 12000);
  pidiendo = (uci) => {
    clearTimeout(respaldo);
    if (!uci || uci === "(none)") return;
    const m = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
    if (uci[4]) m.promotion = uci[4]; // si un peón corona
    setTimeout(() => jugar(m), 300);
  };
  motor.postMessage("setoption name Skill Level value " + nivel.skill);
  // UCI_Elo hace que el robot juegue como alguien con ese rating
  motor.postMessage("setoption name UCI_LimitStrength value " + (nivel.elo ? "true" : "false"));
  if (nivel.elo) motor.postMessage("setoption name UCI_Elo value " + nivel.elo);
  motor.postMessage("position fen " + juego.fen());
  // "movetime" pone un límite de tiempo para que el robot no tarde demasiado en el teléfono
  motor.postMessage("go depth " + nivel.profundidad + (nivel.tiempo ? " movetime " + nivel.tiempo : ""));
}

function jugarContraRobot(nivel) {
  modoRobot = nivel;
  crearMotor();
  soyCreador = true; numPartida = 0;
  miColor = "w";
  rival = "robot";
  juego.reset();
  terminada = false;
  mostrarPartida(null);
  despuesDeJugar();
}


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
const miId = (() => { // mi nombre secreto en la sala (se guarda para volver a entrar si recargas)
  try { const g = sessionStorage.getItem("ajzId"); if (g) return g; } catch {}
  const n = Math.random().toString(36).slice(2, 10);
  try { sessionStorage.setItem("ajzId", n); } catch {}
  return n;
})();
let soyCreador = false; // quien crea la sala (o juega contra el robot)
let numPartida = 0;     // 0 = primera partida, 1 = primera revancha...
// en partidas pares el creador juega con blancas; en la revancha se cambian
function colorPara(n, creador) { return (n % 2 === 0) === creador ? "w" : "b"; }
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
  $("estadoMenu").textContent = t("creando");
  soyCreador = true; numPartida = 0;
  miColor = "w"; // quien crea la sala juega con blancas
  rival = null;
  conectarBuzon(codigo, () => {
    mostrarPartida(codigo);
    ponerEstado(t("comparte", { c: codigo }));
    abrirEspera(codigo);
  });
}

// ---------- Invitación con enlace ----------
// El enlace lleva el código: https://ajedrez01.vercel.app/?sala=ABC123
function enlaceSala(codigo) { return location.origin + location.pathname + "?sala=" + codigo; }
function abrirEspera(codigo) {
  $("esperaCodigo").textContent = codigo;
  $("espera").classList.remove("oculto");
}
function cerrarEspera() { $("espera").classList.add("oculto"); }
async function compartirInvitacion() {
  const url = enlaceSala(codigoActual);
  const texto = t("invitaTexto");
  if (navigator.share) {
    try { await navigator.share({ title: "Ajedrez 1 vs 1", text: texto, url }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  // si el teléfono no tiene "compartir", abrimos WhatsApp directo
  window.open("https://wa.me/?text=" + encodeURIComponent(texto + " " + url), "_blank");
}
async function copiarEnlace(boton) {
  try { await navigator.clipboard.writeText(enlaceSala(codigoActual)); } catch {}
  const antes = boton.textContent;
  boton.textContent = t("copiado");
  setTimeout(() => (boton.textContent = antes), 1500);
}

function unirseSala(codigoDirecto) {
  // limpia el código: quita espacios y signos, y pasa a mayúsculas
  const codigo = (typeof codigoDirecto === "string" ? codigoDirecto : $("codigoInput").value).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(-6);
  if (codigo.length !== 6) { $("estadoMenu").textContent = t("codigo6"); return; }
  $("estadoMenu").textContent = t("conectando");
  rival = null;
  miColor = null;
  soyCreador = false;
  conectarBuzon(codigo, () => {
    enviar({ tipo: "hola" });
    // si en 10 segundos nadie contesta, la sala no está abierta
    setTimeout(() => {
      if (!rival) $("estadoMenu").textContent = t("noSala");
    }, 10000);
  });
}

function recibirMensaje(m) {
  // --- mensajes para entrar a la sala ---
  if (m.tipo === "hola") {
    if (!soyCreador) return;                          // solo contesta quien creó la sala
    if (rival && rival !== m.de) { enviar({ tipo: "llena", para: m.de }); return; }
    rival = m.de;
    cerrarEspera();
    enviar({ tipo: "bienvenido", para: m.de, pgn: juego.pgn(), n: numPartida, colorRival: miColor === "w" ? "b" : "w" });
    ponerEstado(t("rivalConectado") + " " + textoTurno());
    dibujarTablero();
    return;
  }
  if (m.tipo === "bienvenido") {
    if (rival) return;
    rival = m.de;
    miColor = m.colorRival;
    numPartida = m.n || 0;
    if (m.pgn) { try { juego.loadPgn(m.pgn); } catch {} }
    mostrarPartida(codigoActual);
    ponerEstado(t("conectado") + " " + textoTurno());
    actualizarHistorial();
    return;
  }
  if (m.tipo === "llena") { $("estadoMenu").textContent = t("llena"); return; }

  // --- de aquí en adelante, solo escuchamos a nuestro rival ---
  if (m.de !== rival) return;
  if (m.tipo === "sync?") {
    enviar({ tipo: "sync", pgn: juego.pgn(), n: numPartida });
  } else if (m.tipo === "sync") {
    if ((m.n || 0) > numPartida) nuevaPartida(false, m.n); // me perdí la revancha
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
    terminar("gane", "rivalSeRindio");
  } else if (m.tipo === "revancha") {
    if ((m.n || 0) > numPartida) nuevaPartida(false, m.n); // si los dos la piden a la vez, no se cruzan los colores
  }
}

// ---------- 4. Dibujar el tablero ----------
// ¿Las negras se ven abajo? (si juegas con negras, o si giraste el tablero)
let girado = false;
function negrasAbajo() { return (miColor === "b") !== girado; }

// ---------- Arrastrar piezas con el dedo, como en chess.com ----------
let arrastre = null; // { desde, fantasma, x, y, movido }
let soltada = false;  // si la jugada fue arrastrada, no hace falta animarla
function empezarArrastre(e, nombre) {
  if (terminada || !rival || juego.turn() !== miColor) return tocarCasilla(nombre);
  const pieza = juego.get(nombre);
  const esMia = pieza && pieza.color === miColor;
  const esEnroqueConTorre = seleccion && juego.get(seleccion)?.type === "k" && pieza?.type === "r" && esMia;
  if (!esMia || esEnroqueConTorre) return tocarCasilla(nombre); // tocar destino
  e.preventDefault();
  seleccion = nombre;
  dibujarTablero();
  const casilla = document.querySelector('#tablero [data-casilla="' + nombre + '"]');
  const img = casilla.querySelector(".pieza");
  const lado = casilla.getBoundingClientRect().width;
  const fantasma = img.cloneNode();
  fantasma.className = "fantasma";
  fantasma.style.width = fantasma.style.height = lado * 1.15 + "px";
  document.body.appendChild(fantasma);
  arrastre = { desde: nombre, fantasma, img, x: e.clientX, y: e.clientY, movido: false };
  moverFantasma(e.clientX, e.clientY);
  fantasma.style.display = "none"; // aparece solo si el dedo se mueve
}
function moverFantasma(x, y) {
  const f = arrastre.fantasma;
  f.style.left = x - f.offsetWidth / 2 + "px";
  f.style.top = y - f.offsetHeight / 2 + "px";
}
document.addEventListener("pointermove", (e) => {
  if (!arrastre) return;
  if (!arrastre.movido && Math.hypot(e.clientX - arrastre.x, e.clientY - arrastre.y) > 6) {
    arrastre.movido = true;
    arrastre.fantasma.style.display = "block";
    arrastre.img.style.opacity = "0.25";
  }
  if (arrastre.movido) moverFantasma(e.clientX, e.clientY);
});
function terminarArrastre(e) {
  if (!arrastre) return;
  const a = arrastre;
  arrastre = null;
  a.fantasma.remove();
  a.img.style.opacity = "";
  if (!a.movido) return; // fue un toque: la pieza queda seleccionada
  const debajo = document.elementFromPoint(e.clientX, e.clientY);
  const destino = debajo && debajo.closest && debajo.closest(".casilla");
  if (destino && destino.dataset.casilla !== a.desde) {
    soltada = true;
    tocarCasilla(destino.dataset.casilla);
    soltada = false;
  } else dibujarTablero();
}
document.addEventListener("pointerup", terminarArrastre);
document.addEventListener("pointercancel", terminarArrastre);

// Al terminar, como en chess.com: casilla y medallita en cada rey
const CORONA = '<svg viewBox="0 0 24 24"><path fill="#fff" d="M3 18h18l-1.6-9.5-4.9 3.7L12 5l-2.5 7.2-4.9-3.7z"/></svg>';
function marcarRey(div, color) {
  const medalla = document.createElement("span");
  medalla.className = "medalla";
  if (!fin.ganador) { div.classList.add("rey-tablas"); medalla.textContent = "½"; }
  else if (color === fin.ganador) { div.classList.add("rey-gana"); medalla.innerHTML = CORONA; }
  else { div.classList.add("rey-pierde"); medalla.textContent = fin.motivo === "porMate" ? "#" : "⚑"; }
  div.appendChild(medalla);
}

// posición de una casilla en la pantalla (columna y fila de 0 a 7)
function posPantalla(casilla) {
  const c = "abcdefgh".indexOf(casilla[0]), f = Number(casilla[1]);
  return negrasAbajo() ? [7 - c, f - 1] : [c, 8 - f];
}
// Deslizar una pieza desde "desde" hasta "hasta", como en chess.com
function deslizar(desde, hasta) {
  const img = document.querySelector('#tablero [data-casilla="' + hasta + '"] .pieza');
  if (!img) return;
  const lado = $("tablero").clientWidth / 8;
  const [x1, y1] = posPantalla(desde), [x2, y2] = posPantalla(hasta);
  img.style.transition = "none";
  img.style.transform = `translate(${(x1 - x2) * lado}px, ${(y1 - y2) * lado}px)`;
  img.style.zIndex = 5;
  img.getBoundingClientRect(); // obliga al navegador a "ver" la posición inicial
  img.style.transition = "transform 0.18s ease-out";
  img.style.transform = "translate(0, 0)";
}

// Barras de jugadores (arriba el rival, abajo tú) con las piezas capturadas, como en chess.com
function actualizarBarras() {
  if (!miColor) return;
  const comidas = { w: [], b: [] }; // piezas que capturó cada color
  for (const m of juego.history({ verbose: true })) if (m.captured) comidas[m.color].push(m.captured);
  const puntos = (c) => comidas[c].reduce((s, p) => s + VALOR[p], 0);
  const orden = "pnbrq";
  const pintar = (id, color, nombre) => {
    const barra = $(id);
    const otro = color === "w" ? "b" : "w";
    const ventaja = puntos(color) - puntos(otro);
    barra.querySelector(".nombre").textContent = nombre;
    barra.querySelector(".avatar").src = RUTA_PIEZAS + color + "K.svg";
    const caja = barra.querySelector(".comidas");
    caja.innerHTML = "";
    for (const p of comidas[color].sort((a, b) => orden.indexOf(a) - orden.indexOf(b))) caja.appendChild(imagenPieza(otro, p));
    if (ventaja > 0) { const s = document.createElement("span"); s.textContent = "+" + ventaja; caja.appendChild(s); }
    barra.classList.toggle("turno", !terminada && juego.turn() === color);
  };
  const rivalColor = miColor === "w" ? "b" : "w";
  const abajo = girado ? rivalColor : miColor, arriba = girado ? miColor : rivalColor;
  const nombreDe = (c) => c === miColor ? t("tu") : modoRobot ? t("robot") + " · " + t(modoRobot) : t("rival");
  pintar("barraAbajo", abajo, nombreDe(abajo));
  pintar("barraArriba", arriba, nombreDe(arriba));
}

function dibujarTablero(animar = false) {
  actualizarBarras();
  const tablero = $("tablero");
  tablero.innerHTML = "";
  const filas = negrasAbajo() ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1];
  const columnas = negrasAbajo() ? "hgfedcba" : "abcdefgh";
  const posibles = seleccion ? juego.moves({ square: seleccion, verbose: true }).map(m => m.to) : [];
  const historial = juego.history({ verbose: true });
  const ultima = historial[historial.length - 1];

  for (const fila of filas) {
    for (const col of columnas) {
      const nombre = col + fila;              // por ejemplo "e4"
      const div = document.createElement("div");
      const esClara = ("abcdefgh".indexOf(col) + fila) % 2 === 1;
      div.className = "casilla " + (esClara ? "clara" : "oscura");
      div.dataset.casilla = nombre;
      // para lectores de pantalla y teclado: cada casilla dice su nombre y su pieza
      div.setAttribute("role", "button");
      div.tabIndex = 0;

      const pieza = juego.get(nombre);
      if (pieza) {
        div.appendChild(imagenPieza(pieza.color, pieza.type));
        div.classList.add(pieza.color === "w" ? "pieza-blanca" : "pieza-negra");
        if (pieza.type === "k" && pieza.color === juego.turn() && juego.inCheck()) div.classList.add("jaque");
        if (pieza.type === "k" && terminada && fin) marcarRey(div, pieza.color);
      }
      if (nombre === seleccion) div.classList.add("seleccionada");
      if (posibles.includes(nombre)) div.classList.add("posible");
      if (ultima && (ultima.from === nombre || ultima.to === nombre)) div.classList.add("ultima");

      const p2 = juego.get(nombre);
      div.setAttribute("aria-label", nombre + (p2 ? " " + SIMBOLOS[p2.color + p2.type] : ""));
      div.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tocarCasilla(nombre); } });
      div.addEventListener("pointerdown", (e) => empezarArrastre(e, nombre));
      tablero.appendChild(div);
    }
  }
  if (animar && ultima) {
    deslizar(ultima.from, ultima.to);
    // en el enroque también se desliza la torre
    const f = ultima.from[1];
    if (ultima.flags.includes("k")) deslizar("h" + f, "f" + f);
    if (ultima.flags.includes("q")) deslizar("a" + f, "d" + f);
  }
}

// ---------- 5. Cuando el jugador toca una casilla ----------
function tocarCasilla(nombre) {
  if (terminada || !rival) return;
  if (juego.turn() !== miColor) return; // no es tu turno

  const pieza = juego.get(nombre);
  if (seleccion) {
    let destino = nombre;
    // Enroque estilo chess.com: rey seleccionado + tocar tu propia torre
    const sel = juego.get(seleccion);
    if (sel && sel.type === "k" && pieza && pieza.type === "r" && pieza.color === miColor) {
      const enroque = juego.moves({ square: seleccion, verbose: true })
        .find(m => (m.flags.includes("k") && nombre[0] === "h") || (m.flags.includes("q") && nombre[0] === "a"));
      if (enroque) destino = enroque.to;
    }
    const jugadas = juego.moves({ square: seleccion, verbose: true }).filter(m => m.to === destino);
    if (jugadas.length > 0) {
      if (jugadas[0].promotion) pedirPromocion(seleccion, destino);
      else hacerJugada({ from: seleccion, to: destino });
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
// tocar fuera de la ventanita cancela la coronación
$("promocion").addEventListener("click", (e) => {
  if (e.target.id === "promocion") { $("promocion").classList.add("oculto"); seleccion = null; dibujarTablero(); }
});

// ---------- 6. Revisar si la partida terminó ----------
function despuesDeJugar() {
  sonidoDeJugada();
  dibujarTablero(!soltada);
  actualizarHistorial();
  if (juego.isCheckmate()) {
    const gane = juego.turn() !== miColor;
    terminar(gane ? "gane" : "perdi", "porMate");
  } else if (juego.isDraw() || juego.isStalemate()) {
    const motivo = juego.isStalemate() ? "ahogado" : juego.isThreefoldRepetition() ? "repeticion"
      : juego.isInsufficientMaterial() ? "material" : "regla50";
    terminar("tablas", motivo);
  } else {
    ponerEstado((juego.inCheck() ? t("jaque") + " " : "") + textoTurno());
    if (modoRobot) turnoDelRobot();
  }
}

// Pantalla grande de final: GANASTE / PERDISTE / TABLAS
let fin = null; // { ganador: "w" | "b" | null, motivo }
function terminar(resultado, motivo) {
  terminada = true;
  const otro = miColor === "w" ? "b" : "w";
  fin = { ganador: resultado === "gane" ? miColor : resultado === "perdi" ? otro : null, motivo };
  dibujarTablero(); // pinta los reyes: verde el ganador, rojo el perdedor
  const titulo = resultado === "gane" ? t("ganaste") : resultado === "perdi" ? t("perdiste") : t("tablas");
  const emoji = resultado === "gane" ? "🏆" : resultado === "perdi" ? "😔" : "🤝";
  ponerEstado(titulo + " · " + t(motivo));
  $("finalEmoji").textContent = emoji;
  $("finalTitulo").textContent = titulo;
  $("finalMotivo").textContent = t(motivo);
  $("final").className = resultado; // da el color: verde, rojo o gris
  setTimeout(() => $("final").classList.add("visible"), 450);
  $("btnRevancha").classList.remove("oculto");
  $("btnRendirse").classList.add("oculto");
}

function confeti() {
  const caja = $("confeti");
  caja.innerHTML = "";
  const colores = ["#7fc241", "#f4c430", "#e8574e", "#4aa3df", "#ffffff"];
  for (let i = 0; i < 60; i++) {
    const p = document.createElement("i");
    p.style.left = Math.random() * 100 + "%";
    p.style.background = colores[i % colores.length];
    p.style.animationDelay = Math.random() * 0.8 + "s";
    p.style.animationDuration = 1.8 + Math.random() * 1.5 + "s";
    caja.appendChild(p);
  }
  setTimeout(() => (caja.innerHTML = ""), 4000);
}

function nuevaPartida(avisar, n) {
  $("final").className = "oculto";
  $("promocion").classList.add("oculto");
  fin = null;
  juego.reset();
  terminada = false;
  seleccion = null;
  numPartida = n ?? numPartida + 1;
  miColor = colorPara(numPartida, soyCreador); // en la revancha se cambian los colores
  pararMotor();
  $("miColor").textContent = miColor === "w" ? t("blancas") : t("negras");
  $("btnRevancha").classList.add("oculto");
  $("btnRendirse").classList.remove("oculto");
  if (avisar) enviar({ tipo: "revancha", n: numPartida });
  despuesDeJugar();
}

// ---------- 7. Ayudantes ----------
function textoTurno() {
  return juego.turn() === miColor ? t("teToca") : t("turnoRival");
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
  // contra el robot no hay sala: mostramos el nivel del robot
  $("infoSala").classList.toggle("oculto", !codigo);
  $("btnCopiar").classList.toggle("oculto", !codigo);
  $("infoRobot").classList.toggle("oculto", !!codigo);
  $("btnDeshacer").classList.toggle("oculto", !!codigo);
  if (codigo) $("codigoSala").textContent = codigo;
  else $("nivelRobot").textContent = t("robot") + " · " + t(modoRobot);
  $("miColor").textContent = miColor === "w" ? t("blancas") : t("negras");
  dibujarTablero();
}

// ---------- 8. Conectar los botones ----------
// Letra grande: se guarda en el teléfono
function ponerLetra(grande) {
  document.documentElement.classList.toggle("letra-grande", grande);
  $("btnLetra").setAttribute("aria-pressed", grande);
  try { localStorage.setItem("letraGrande", grande ? "1" : "0"); } catch {}
}
try { ponerLetra(localStorage.getItem("letraGrande") === "1"); } catch {}
$("btnLetra").onclick = () => ponerLetra(!document.documentElement.classList.contains("letra-grande"));

// Tablerito de adorno en el menú (posición inicial), como en chess.com
(function dibujarMiniTablero() {
  const mini = $("miniTablero");
  const inicio = new Chess();
  for (const fila of [8, 7, 6, 5, 4, 3, 2, 1]) for (const col of "abcdefgh") {
    const c = document.createElement("div");
    c.className = ("abcdefgh".indexOf(col) + fila) % 2 === 1 ? "clara" : "oscura";
    const p = inicio.get(col + fila);
    if (p) c.appendChild(imagenPieza(p.color, p.type));
    mini.appendChild(c);
  }
})();

// navegar entre las vistas del menú
function verVista(id) {
  for (const v of ["vistaPrincipal", "vistaAmigo", "vistaRobot"]) $(v).classList.toggle("oculto", v !== id);
  $("estadoMenu").textContent = "";
}
$("irAmigo").onclick = () => verVista("vistaAmigo");
$("irRobot").onclick = () => verVista("vistaRobot");
document.querySelectorAll("#menu .atras").forEach(b => (b.onclick = () => verVista("vistaPrincipal")));
$("btnCrear").onclick = () => { prepararAudio(); crearSala(); };
$("btnUnirse").onclick = () => { prepararAudio(); unirseSala(); };
$("btnCompartir").onclick = compartirInvitacion;
$("btnCopiarEnlace").onclick = (e) => copiarEnlace(e.currentTarget);
$("btnCancelarEspera").onclick = () => location.replace(location.pathname);
// el código se escribe solo en mayúsculas y entra solo al llegar a 6 letras
$("codigoInput").addEventListener("input", (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (e.target.value.length === 6) unirseSala();
});
$("codigoInput").addEventListener("keydown", (e) => { if (e.key === "Enter") unirseSala(); });
$("btnCopiar").onclick = (e) => copiarEnlace(e.currentTarget);
let confirmando = null;
$("btnRendirse").onclick = () => {
  if (terminada || !rival) return;
  const b = $("btnRendirse");
  if (!confirmando) { // primer toque: pregunta, para no rendirse sin querer
    b.textContent = t("seguro"); b.classList.add("peligro");
    confirmando = setTimeout(() => { confirmando = null; b.textContent = t("rendirse"); b.classList.remove("peligro"); }, 3000);
    return;
  }
  clearTimeout(confirmando); confirmando = null; b.textContent = t("rendirse"); b.classList.remove("peligro");
  enviar({ tipo: "rendicion" });
  terminar("perdi", "teRendisteSub");
};
$("btnRevancha").onclick = () => { if (terminada) nuevaPartida(true); };
$("btnMenu").onclick = () => location.replace(location.pathname); // volver al menú
$("btnDeshacer").onclick = () => {
  if (!modoRobot || terminada || juego.history().length === 0) return;
  pararMotor();
  juego.undo();                                   // quita la jugada del robot...
  if (juego.turn() !== miColor) juego.undo();      // ...y la tuya
  seleccion = null;
  dibujarTablero();
  actualizarHistorial();
  ponerEstado(textoTurno());
  if (juego.turn() !== miColor) turnoDelRobot();   // si juegas con negras y no queda nada, el robot vuelve a empezar
};
$("btnGirar").onclick = () => { girado = !girado; dibujarTablero(); };
$("finalRevancha").onclick = () => { if (terminada) nuevaPartida(true); };
$("finalMenu").onclick = () => location.replace(location.pathname);
$("finalCerrar").onclick = () => ($("final").className = "oculto");
for (const nivel of ["novato", "intermedio", "dificil", "imposible"]) {
  $("robot-" + nivel).onclick = () => { prepararAudio(); jugarContraRobot(nivel); };
}
// selector de idioma
const sel = $("selIdioma");
for (const codigo in TEXTOS) {
  const op = document.createElement("option");
  op.value = codigo; op.textContent = TEXTOS[codigo].nombre;
  sel.appendChild(op);
}
sel.value = idioma;
sel.onchange = () => {
  idioma = sel.value;
  try { localStorage.setItem("idioma", idioma); } catch {}
  traducirPagina();
};
traducirPagina();

// ¿Llegaste con un enlace de invitación? Entramos solos a la sala.
const salaDelEnlace = new URLSearchParams(location.search).get("sala");
if (salaDelEnlace) {
  verVista("vistaAmigo");
  $("codigoInput").value = salaDelEnlace.toUpperCase().slice(0, 6);
  unirseSala(salaDelEnlace.toUpperCase());
}
