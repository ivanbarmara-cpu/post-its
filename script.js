import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, doc, updateDoc, deleteDoc, serverTimestamp }
    from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
 
const firebaseConfig = {
    apiKey: "AIzaSyD3SX09vbTV8IopR79EQz2eq2JunwAANe4",
    authDomain: "post-its-71bda.firebaseapp.com",
    projectId: "post-its-71bda",
    storageBucket: "post-its-71bda.firebasestorage.app",
    messagingSenderId: "482785234508",
    appId: "1:482785234508:web:c261d80eaae6c31ad26ee9"
};
 
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const coleccion = collection(db, "postits");
 
// ---------- Elementos ----------
const lienzo = document.getElementById("lienzo");
const modal = document.getElementById("modal");
const tituloModal = document.getElementById("tituloModal");
const btnAniadir = document.getElementById("btnAniadir");
const btnGuardar = document.getElementById("guardar");
const btnCancelar = document.getElementById("cancelar");
const inputTitulo = document.getElementById("titulo");
const inputTexto = document.getElementById("texto");
const inputColor = document.getElementById("color");
const modalBorrar = document.getElementById("modalBorrar");
const btnAceptarBorrar = document.getElementById("aceptarBorrar");
const btnCancelarBorrar = document.getElementById("cancelarBorrar");
 
// ---------- Estado ----------
const notas = new Map();   // id -> elemento DOM
let idEditando = null;     // null = creando, string = editando
let zTop = 1;
 
// Umbrales de gestos (ajústalos probando en el móvil)
const DOBLE_TAP_MS = 300;
const MOVIMIENTO_MIN = 8;   // px: por debajo es un "toque", no un arrastre
const SWIPE_DIST = 80;      // px
const SWIPE_MS = 300;       // ms
 
// ---------- LEER en tiempo real ----------
onSnapshot(coleccion, (snapshot) => {
    snapshot.docChanges().forEach((cambio) => {
        const id = cambio.doc.id;
        const datos = cambio.doc.data();
 
        if (cambio.type === "added") {
            crearNota(id, datos);
        }
        if (cambio.type === "modified") {
            const nota = notas.get(id);
            if (nota) pintarNota(nota, datos);
        }
        if (cambio.type === "removed") {
            const nota = notas.get(id);
            if (nota) nota.remove();
            notas.delete(id);
        }
    });
}, (error) => console.error("Error en onSnapshot:", error));
 
function crearNota(id, datos) {
    const nota = document.createElement("div");
    nota.classList.add("postit");
 
    const titulo = document.createElement("h3");
    titulo.classList.add("titulo");
    const texto = document.createElement("p");
    nota.appendChild(titulo);
    nota.appendChild(texto);
 
    pintarNota(nota, datos);
    activarGestos(nota, id);
 
    lienzo.appendChild(nota);
    notas.set(id, nota);
}
 
// Actualiza el aspecto de una nota con los datos de Firebase
function pintarNota(nota, datos) {
    nota.style.left = datos.coordenadaX + "px";
    nota.style.top = datos.coordenadaY + "px";
    nota.style.backgroundColor = datos.color;
    nota.querySelector(".titulo").textContent = datos.titulo || "";
    nota.querySelector("p").textContent = datos.texto || "";
    nota.dataset.titulo = datos.titulo || "";
    nota.dataset.texto = datos.texto || "";
    nota.dataset.color = datos.color;
}
 
// ---------- CREAR / ACTUALIZAR (mismo modal) ----------
function abrirModalCrear() {
    idEditando = null;
    tituloModal.textContent = "Nueva nota";
    inputTitulo.value = "";
    inputTexto.value = "";
    inputColor.value = "#ffeb3b";
    modal.classList.remove("oculto");
}
 
function abrirModalEditar(id) {
    const nota = notas.get(id);
    if (!nota) return;
    idEditando = id;
    tituloModal.textContent = "Editar nota";
    inputTitulo.value = nota.dataset.titulo;
    inputTexto.value = nota.dataset.texto;
    inputColor.value = nota.dataset.color;
    modal.classList.remove("oculto");
}
 
function cerrarModal() {
    modal.classList.add("oculto");
    idEditando = null;
}
 
btnAniadir.addEventListener("click", abrirModalCrear);
btnCancelar.addEventListener("click", cerrarModal);
 
btnGuardar.addEventListener("click", async () => {
    const titulo = inputTitulo.value.trim();
    const texto = inputTexto.value.trim();
    if (!titulo && !texto) {
        alert("Escribe un título o un texto");
        return;
    }
 
    try {
        if (idEditando) {
            await updateDoc(doc(db, "postits", idEditando), {
                titulo, texto, color: inputColor.value
            });
        } else {
            const ref = await addDoc(coleccion, {
                titulo,
                texto,
                color: inputColor.value,
                coordenadaX: Math.round(window.innerWidth / 2 - 75 + (Math.random() * 80 - 40)),
                coordenadaY: Math.round(window.innerHeight / 2 - 75 + (Math.random() * 80 - 40)),
                fechaCreacion: serverTimestamp()
            });
            await updateDoc(ref, { id: ref.id }); // campo id que pide el enunciado
        }
        cerrarModal();
    } catch (error) {
        console.error("Error al guardar:", error);
        alert("No se pudo guardar. Revisa la consola.");
    }
});
 
// ---------- BORRAR: modal de confirmación (devuelve una promesa) ----------
function confirmarBorrado() {
    return new Promise((resolve) => {
        modalBorrar.classList.remove("oculto");
        const terminar = (respuesta) => {
            modalBorrar.classList.add("oculto");
            btnAceptarBorrar.onclick = null;
            btnCancelarBorrar.onclick = null;
            resolve(respuesta);
        };
        btnAceptarBorrar.onclick = () => terminar(true);
        btnCancelarBorrar.onclick = () => terminar(false);
    });
}
 
// ---------- GESTOS: arrastrar, doble tap, swipe ----------
let ultimoTapId = null;
let ultimoTapHora = 0;
 
function limitar(valor, min, max) {
    return Math.min(Math.max(valor, min), max);
}
 
function activarGestos(nota, id) {
    let offsetX, offsetY;          // distancia dedo -> esquina de la nota
    let inicioX, inicioY, inicioHora;
    let origenX, origenY;          // posición de partida (para restaurar)
    let movida = false;
    let ocupada = false;           // true mientras se espera la confirmación
 
    nota.addEventListener("touchstart", (e) => {
        if (ocupada || e.touches.length > 1) return;
        const toque = e.touches[0];
        const rect = nota.getBoundingClientRect();
 
        offsetX = toque.clientX - rect.left;
        offsetY = toque.clientY - rect.top;
        inicioX = toque.clientX;
        inicioY = toque.clientY;
        inicioHora = Date.now();
        origenX = nota.offsetLeft;
        origenY = nota.offsetTop;
        movida = false;
 
        nota.classList.remove("volviendo");
        nota.classList.add("arrastrando");
        nota.style.zIndex = ++zTop;
    }, { passive: true });
 
    nota.addEventListener("touchmove", (e) => {
        if (ocupada) return;
        e.preventDefault(); // evita scroll/zoom del navegador
        const toque = e.touches[0];
 
        if (Math.abs(toque.clientX - inicioX) > MOVIMIENTO_MIN ||
            Math.abs(toque.clientY - inicioY) > MOVIMIENTO_MIN) {
            movida = true;
        }
        if (!movida) return;
 
        const x = limitar(toque.clientX - offsetX, 0, window.innerWidth - nota.offsetWidth);
        const y = limitar(toque.clientY - offsetY, 0, window.innerHeight - nota.offsetHeight);
        nota.style.left = x + "px";
        nota.style.top = y + "px";
    }, { passive: false });
 
    nota.addEventListener("touchend", async (e) => {
        if (ocupada) return;
        nota.classList.remove("arrastrando");
 
        const toque = e.changedTouches[0];
        const dx = toque.clientX - inicioX;
        const dy = toque.clientY - inicioY;
        const dt = Date.now() - inicioHora;
 
        // 1) Toque sin movimiento -> posible doble tap
        if (!movida) {
            const ahora = Date.now();
            if (ultimoTapId === id && ahora - ultimoTapHora < DOBLE_TAP_MS) {
                ultimoTapId = null;
                abrirModalEditar(id);
            } else {
                ultimoTapId = id;
                ultimoTapHora = ahora;
            }
            return;
        }
 
        // 2) Swipe horizontal rápido -> intento de borrado
        const esSwipe = Math.abs(dx) > SWIPE_DIST && Math.abs(dx) > Math.abs(dy) && dt < SWIPE_MS;
        if (esSwipe) {
            ocupada = true;
            const aceptado = await confirmarBorrado();
            if (aceptado) {
                try {
                    await deleteDoc(doc(db, "postits", id)); // onSnapshot la quita del DOM
                } catch (error) {
                    console.error("Error al borrar:", error);
                    volverAlOrigen();
                }
            } else {
                volverAlOrigen();
            }
            ocupada = false;
            return;
        }
 
        // 3) Arrastre normal -> guardar coordenadas al soltar
        try {
            await updateDoc(doc(db, "postits", id), {
                coordenadaX: nota.offsetLeft,
                coordenadaY: nota.offsetTop
            });
        } catch (error) {
            console.error("Error al mover:", error);
        }
    });
 
    // Si el sistema cancela el toque (llamada, gesto del SO...), volver al sitio
    nota.addEventListener("touchcancel", () => {
        nota.classList.remove("arrastrando");
        if (!ocupada) volverAlOrigen();
    });
 
    function volverAlOrigen() {
        nota.classList.add("volviendo"); // activa la transición CSS
        nota.style.left = origenX + "px";
        nota.style.top = origenY + "px";
    }
}