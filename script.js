import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, doc, updateDoc, deleteDoc, serverTimestamp, query, where} 
    from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
import {getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, GoogleAuthProvider, signInWithPopup}
    from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";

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
const auth = getAuth(app);

const lienzo = document.getElementById("lienzo");
const modal = document.getElementById("modal");
const tituloModal = document.getElementById("tituloModal");
const btnAniadir = document.getElementById("btnAniadir");
const btnGuardar = document.getElementById("guardar");
const btnCancelar = document.getElementById("cancelar");
const inputTitulo = document.getElementById("titulo");
const inputTexto = document.getElementById("texto");
let inputColor = document.getElementById("color");
const muestraColor = document.getElementById("muestraColor");

let idEditando = null; 
let listaNotas = [];
let zTop = 1;

onAuthStateChanged(auth, (user) => {
    if (user){
        document.getElementById("seccionLogin").style.display = "none";
        document.getElementById("seccionApp").style.display = "block";
        cargarNotas();
    } else {
        document.getElementById("seccionLogin").style.display = "block";
        document.getElementById("seccionApp").style.display = "none";
    }
});

//Botón registro
document.getElementById("btnRegistro").addEventListener("click", async () => {
    let email = document.getElementById("emailLogin").value;
    let pass = document.getElementById("passLogin").value;

    if(!email || !pass) {
        alert("Introduce correo y contraseña para registrarte.");
        return;
    }

    try{
        await createUserWithEmailAndPassword(auth, email, pass);
        alert("¡Usuario registrado e iniciado con éxito!");
    } catch (error) {
        alert("Error en el registro: " + error.message);
    }
});

//Botón iniciar sesión
document.getElementById("btnLogin").addEventListener("click", async () => {
    let email = document.getElementById("emailLogin").value;
    let pass = document.getElementById("passLogin").value;

    if(!email || !pass){
        alert("Introduce correo y contraseña.");
        return;
    }

    try {
        await signInWithEmailAndPassword(auth, email, pass);
    }catch (error){
        alert("Error al iniciar sesión: " + error.message);
    }
});

//Botón para Iniciar Sesión con Google
document.getElementById("btnGoogle").addEventListener("click", async () => {
    const provider = new GoogleAuthProvider();
    try {
        // Esto abre la ventana emergente de Google
        await signInWithPopup(auth, provider);
    } catch (error) {
        alert("Error al iniciar sesión con Google: " + error.message);
    }
});

//Botón cerrar sesión
document.getElementById("btnCerrarSesion").addEventListener("click", async () => {
    await signOut(auth);
});

async function cargarNotas() {
    lienzo.innerHTML = ""; 

    const user = auth.currentUser;
    if (!user) return;

    const q = query(coleccion, where("uid", "==", user.uid));
    const querySnapshot = await getDocs(q);

    listaNotas = querySnapshot.docs;

    for (let notaDoc of listaNotas) {
        let datos = notaDoc.data();
        let id = notaDoc.id;

        const divNota = document.createElement("div");
        divNota.classList.add("postit");
        divNota.style.left = (datos.coordenadaX || 50) + "px";
        divNota.style.top = (datos.coordenadaY || 50) + "px";
        divNota.style.backgroundColor = datos.color || "#ffeb3b";

        divNota.innerHTML = `
            <div class="contenido-nota">
                <h3 class="titulo">${datos.titulo || ""}</h3>
                <p>${datos.texto || ""}</p>
            </div>
            <div class="acciones-postit" style="margin-top: 10px; display: flex; gap: 5px;">
                <button class="btn-editar" data-id="${id}" style="padding: 2px 6px; font-size: 12px; cursor: pointer;">Editar</button>
                <button class="btn-borrar" data-id="${id}" style="padding: 2px 6px; font-size: 12px; background: #ff5252; color: white; border: none; cursor: pointer;">Borrar</button>
            </div>
        `;

        lienzo.appendChild(divNota);


        let offsetX, offsetY, arrastrando = false;

        divNota.addEventListener("pointerdown", (e) => {
            if (e.target.tagName === "BUTTON") return; 
            arrastrando = true;
            offsetX = e.clientX - divNota.offsetLeft;
            offsetY = e.clientY - divNota.offsetTop;
            divNota.style.zIndex = ++zTop;
            divNota.setPointerCapture(e.pointerId);
        });

        divNota.addEventListener("pointermove", (e) => {
            if (!arrastrando) return;
            const x = e.clientX - offsetX;
            const y = e.clientY - offsetY;
            divNota.style.left = x + "px";
            divNota.style.top = y + "px";
        });

        divNota.addEventListener("pointerup", async (e) => {
            if (!arrastrando) return;
            arrastrando = false;
            divNota.releasePointerCapture(e.pointerId);


            try {
                await updateDoc(doc(db, "postits", id), {
                    coordenadaX: divNota.offsetLeft,
                    coordenadaY: divNota.offsetTop
                });
            } catch (error) {
                console.error("Error al actualizar posición:", error);
            }
        });
    }


    const botonesBorrar = document.getElementsByClassName("btn-borrar");
    for (let boton of botonesBorrar) {
        boton.addEventListener("click", async () => {
            if (confirm("¿Estás seguro de que deseas borrar este post-it?")) {
                await deleteDoc(doc(db, "postits", boton.dataset.id));
                cargarNotas(); 
            }
        });
    }


    const botonesEditar = document.getElementsByClassName("btn-editar");
    for (let boton of botonesEditar) {
        boton.addEventListener("click", () => {
            let idBuscado = boton.dataset.id;
            for (let notaDoc of listaNotas) {
                if (notaDoc.id === idBuscado) {
                    let d = notaDoc.data();
                    idEditando = idBuscado;
                    
                    tituloModal.textContent = "Editar nota";
                    inputTitulo.value = d.titulo || "";
                    inputTexto.value = d.texto || "";
                    inputColor.value = d.color || "#ffeb3b";
                    inputColor.classList.remove("oculto");
                    if (muestraColor) muestraColor.classList.add("oculto");
                    
                    modal.classList.remove("oculto");
                }
            }
        });
    }
}


btnAniadir.addEventListener("click", () => {
    idEditando = null;
    tituloModal.textContent = "Nueva nota";
    inputTitulo.value = "";
    inputTexto.value = "";
    inputColor.value = "#ffeb3b";
    inputColor.classList.remove("oculto");
    if (muestraColor) muestraColor.classList.add("oculto");
    modal.classList.remove("oculto");
});


btnCancelar.addEventListener("click", () => {
    modal.classList.add("oculto");
});


btnGuardar.addEventListener("click", async () => {
    let titulo = inputTitulo.value.trim();
    let texto = inputTexto.value.trim();
    let color = inputColor.value;

    if (!titulo && !texto) {
        alert("Por favor, escribe un título o texto");
        return;
    }

    if (idEditando) {
        await updateDoc(doc(db, "postits", idEditando), {
            titulo,
            texto,
            color
        });
    } else {
        let nuevaNota = {
            titulo,
            texto,
            color,
            coordenadaX: Math.round(window.innerWidth / 2 - 75),
            coordenadaY: Math.round(window.innerHeight / 2 - 75),
            fechaCreacion: serverTimestamp(),
            uid: auth.currentUser.uid
        };
        await addDoc(coleccion, nuevaNota);
    }

    modal.classList.add("oculto");
    cargarNotas();
});

function cerrarSelector() {
    inputColor.classList.add("oculto");
    if (muestraColor) {
        muestraColor.style.backgroundColor = inputColor.value;
        muestraColor.classList.remove("oculto");
    }
}

inputColor.addEventListener("input", cerrarSelector);

cargarNotas();