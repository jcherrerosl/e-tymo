# e-tymo

Diccionario etimológico para el móvil, con datos de Wiktionary. Se busca una palabra, en todos los idiomas o en uno concreto, y se sigue su origen hacia atrás término a término.

## Arrancar

```bash
npm install
npx expo start
```

Escanea el QR con Expo Go en Android, o pulsa `w` para abrirla en el navegador.

## Instalar en Android

Cada etiqueta `v*` compila un APK y lo publica en Releases. Va firmado con la clave de pruebas de Expo: vale para instalarlo a mano, no para Google Play.

```bash
git tag v0.1.4 && git push origin v0.1.4
```

## Cómo funciona

- No hay servidor: la app consulta `en.wiktionary.org` y `es.wiktionary.org` y guarda en el móvil las últimas 150 fichas.
- **Árbol:** sale de la edición inglesa. Si no lo tiene, se deduce de la primera frase («From X a, from Y b») y la ficha lo avisa.
- **Texto y acepciones:** en español si el Wikcionario tiene la palabra; si no, en inglés.
- **Varias etimologías:** las dos ediciones se muestran por separado, porque no hay forma fiable de emparejarlas.
- **Orígenes:** son las categorías «X terms derived from Y» de Wiktionary.

| Archivo | Qué hace |
|---|---|
| `src/lib/parse.ts` | Convierte el HTML de Wiktionary en fichas |
| `src/lib/api.ts` | Consultas, límite de peticiones y caché |
| `src/lib/languages.ts` | Idiomas y nombres en español |
| `src/app/` | Pantallas |

## Comprobar

```bash
npm test && npm run typecheck && npx expo lint
```

## Licencia

El código es libre, con licencia [MIT](LICENSE): úsalo, cámbialo y compártelo como quieras. Parte de la plantilla de Expo, también MIT.

El contenido de Wiktionary, incluidos los extractos de `test/fixtures`, es CC BY-SA 4.0. La app enlaza la fuente en cada ficha.
