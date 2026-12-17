# Retro Cassette Player 3D

Reproductor de música con un cassette en 3D hecho con **Three.js**. Busca canciones en la **iTunes Search API**, reproduce el preview de 30 segundos y anima el cassette al ritmo de la música.

**Demo:** https://TU-PROYECTO.vercel.app

## Qué hace

- Cassette modelado 100 % con código (sin modelos externos): carcasa biselada, ventana con cristal, carretes con dientes y etiqueta con la carátula y el título de la canción.
- Los carretes giran más rápido con los graves, y la cinta pasa de un carrete al otro según avanza la canción.
- Una cinta suelta sale del cassette y se desliza sobre la mesa mientras suena la música.
- Botones 3D clicables (anterior, play/pausa, stop, siguiente, buscar).
- Visualizador de audio con Web Audio API, luz LED que late con los graves y luciérnagas en el bosque.
- Buscador con ranking de relevancia que penaliza covers, karaokes y tributos para que salga la versión original.
- Controles de volumen, barra de progreso y atajos de teclado.

## Tecnologías

- Three.js r128 (sin build, cargado por CDN)
- JavaScript, HTML y CSS
- Web Audio API
- iTunes Search API, a través de una función serverless
- Vercel

## Cómo funciona la búsqueda

El navegador nunca llama a Apple directamente. Llama a `/api/search`, una función serverless (`api/search.js`) que:

1. Busca en varias tiendas de iTunes en paralelo.
2. Detecta si lo que escribiste incluye un artista y trae sus canciones con `lookup`, porque a veces la búsqueda por texto no devuelve la versión original.
3. Junta los resultados, quita repetidos y devuelve solo los campos que usa la app.

Así se evitan problemas de CORS, se puede cachear y la app queda lista para usar APIs con clave sin exponerla en el frontend.

## Estructura

```
index.html        Página y panel de controles
style.css         Estilos
script.js         Escena 3D, animación, búsqueda y reproducción
api/search.js     Función serverless (proxy de la API de iTunes)
dev-server.js     Servidor local para desarrollo
```

## Ejecutar en local

Necesitas Node.js 18 o superior.

```bash
node dev-server.js
```

Abre http://localhost:8004. Para ver qué devuelve el buscador:
`http://localhost:8004/api/search?q=bad+bunny&debug=1`

## Desplegar en Vercel

1. Sube el repositorio a GitHub.
2. En Vercel: **Add New → Project** e importa el repo.
3. Framework Preset: **Other**, sin comando de build. Deploy.

## Atajos de teclado

| Tecla | Acción |
| --- | --- |
| `Espacio` | Reproducir / pausar |
| `←` / `→` | Retroceder / adelantar 5 s |
| `Shift` + `←` / `→` | Canción anterior / siguiente |
| `↑` / `↓` | Subir / bajar volumen |
| `M` | Silenciar |
| `/` | Ir al buscador |

## Notas y límites

- Solo se reproducen los **previews de 30 segundos** que ofrece Apple.
- La API de iTunes limita las peticiones por IP; por eso el servidor guarda resultados en caché unos minutos.
- No hay claves ni datos sensibles en el repositorio.

## Créditos

- [Three.js](https://threejs.org/) (MIT)
- Íconos de [Material Design Icons](https://fonts.google.com/icons) (Apache 2.0)
- Datos y previews de la [iTunes Search API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/). Proyecto no afiliado a Apple; los audios pertenecen a sus titulares.

## Licencia

MIT