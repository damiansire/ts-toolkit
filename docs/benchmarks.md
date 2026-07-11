# Benchmarks: ts-toolkit vs. lodash / date-fns

Números reales, medidos localmente, no estimados. Reproducibles con:

```bash
npm run bench:size   # tamaño minificado + gzip (esbuild + zlib)
npm run bench:perf   # throughput real (performance.now())
```

`lodash`, `date-fns` y `@types/lodash` son **devDependencies usadas solo por
estos scripts de medición** (`scripts/benchmarks/`). Ningún paquete
publicable de ts-toolkit depende de ellas.

## Metodología

- **Tamaño de bundle**: cada función (la nuestra y la equivalente madura) se
  bundlea por separado con esbuild (`bundle: true, minify: true,
  treeShaking: true`, formato ESM) a partir de un entry point mínimo que
  importa y usa solo esa función — el escenario real de un consumidor que
  hace `import { x } from 'lib'`. El tamaño final se mide gzip con
  `zlib.gzipSync` sobre el output minificado.
- **Performance**: 200.000 iteraciones (+5.000 de warmup) con
  `performance.now()`, corriendo sobre el **código ya buildeado** en
  `dist/` (el mismo artefacto que consume un usuario final), no sobre
  TypeScript fuente.
- Máquina: Windows 11, Node.js v26.2.0. Los números absolutos varían por
  hardware; las proporciones relativas son la parte estable.

## data: `deepEqual` (objects-deep-compare) vs `lodash.isEqual`

| Métrica                          | objects-deep-compare | lodash.isEqual |
| --------------------------------- | ---------------------: | ---------------: |
| Bundle minificado (bytes)         |                  1382 |            16378 |
| Bundle gzip (bytes)               |                **552** |          **6432** |
| Perf: objetos iguales (ops/seg)   |            **1.374.005** |           427.212 |
| Perf: objetos distintos (ops/seg) |            **1.217.594** |           397.794 |

`deepEqual` pesa **~11.7x menos** gzip que importar `isEqual` de lodash
(aun con tree-shaking activo — lodash no se tree-shakea limpio incluso
importando el subpath `lodash/isEqual.js`) y es **~3.1x más rápido** en
ambos casos, porque implementa solo comparación estructural sin la
maquinaria genérica de lodash (soporte a `Map`/`Set`/`RegExp`/wrappers, etc.).

## date: `DateWizard.addDays` / `subtractDays` (date-wizard-pro) vs `date-fns`

| Métrica                    | date-wizard-pro | date-fns (addDays+subDays) |
| --------------------------- | ----------------: | ----------------------------: |
| Bundle minificado (bytes)   |             1861 |                          480 |
| Bundle gzip (bytes)         |              885 |                        **327** |
| Perf: addDays (ops/seg)     |          504.277 |                  **2.393.470** |
| Perf: subtractDays (ops/seg)|          432.888 |                  **1.668.590** |

Acá gana date-fns en ambas métricas: es **~2.7x más liviano** gzip y
**~4.7x / ~3.9x más rápido**. `date-fns` opera directo sobre `Date`
nativo; `DateWizard` parsea/serializa strings `dd-mm-yyyy` en cada llamada
(validación de fecha real + formateo), que es justamente su propuesta de
valor (API basada en el formato de fecha que usa el dominio, no en objetos
`Date`) pero tiene un costo medible. **Este es el caso real que el ítem
tst-1 pedía exponer**: no toda reimplementación gana: date-wizard-pro se
justifica por ergonomía de API (parseo/validación de `dd-mm-yyyy` sin
tocar `Date`), no por tamaño ni velocidad.

## string: `replaceAllCustom` (replace-all-custom) vs `lodash.replace` (regex global)

| Métrica                 | replace-all-custom | lodash.replace |
| ------------------------ | --------------------: | ----------------: |
| Bundle minificado (bytes)|                  686 |             2283 |
| Bundle gzip (bytes)      |               **418** |           **1111** |
| Perf: replace-all (ops/seg) |         **9.255.017** |          1.250.234 |

`replaceAllCustom` es **~2.7x más liviano** gzip y **~7.4x más rápido**.
Diferencia esperada: `replaceAllCustom` usa un split/join literal (sin
regex), mientras que reproducir "reemplazar todas las ocurrencias
literales" con lodash obliga a construir una regex `/pattern/g` con
escape manual de metacaracteres (costo de compilación de regex en cada
llamada) para lograr el mismo comportamiento no-regex que
`replaceAllCustom` da por default.

## Conclusión

- **data** y **string**: ts-toolkit gana en tamaño y performance porque
  resuelve un subconjunto más chico del problema que lodash (sin la
  cobertura genérica de tipos exóticos ni interpretación de regex).
- **date**: date-fns gana en tamaño y performance; date-wizard-pro se
  justifica por ergonomía de API sobre el formato `dd-mm-yyyy`, no por
  eficiencia — esa es la ganancia real (y el costo real) que había que
  documentar en vez de asumir.
