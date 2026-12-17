# Kiwi

**Plataforma de custodia de fondos (escrow) para compraventas entre personas en Bolivia.** El comprador paga, Kiwi retiene los fondos y el vendedor los recibe cuando el comprador confirma la entrega y los libera.

> Proyecto de grado en desarrollo. **El pago es simulado: no se mueve dinero real.**

## Cómo funciona

1. El vendedor publica un producto y recibe un código de acceso con su QR.
2. El comprador se une al contrato con ese código.
3. El comprador paga (simulado) y los fondos quedan en custodia.
4. El vendedor envía el producto y el comprador confirma la recepción.
5. El comprador libera los fondos. Mientras están en custodia, cualquiera de los dos puede abrir una disputa.

## Puesta en marcha

Necesitas Node 22 o superior y Docker en ejecución.

```bash
npm install                  # CLI de Supabase y Deno
npx supabase start           # base de datos, autenticación y almacenamiento locales
npx supabase status          # muestra la URL y la clave pública (anon)

cd frontend
npm install
npx expo start
```

La app necesita dos variables públicas; consulta [frontend/README.md](frontend/README.md). Los correos con códigos de acceso no salen a internet en local: se leen en el buzón de pruebas que indica `npx supabase status`.

## Pruebas

| Qué se prueba | Comando | Carpeta |
|---|---|---|
| Base de datos, permisos y estados del contrato | `npx supabase test db` | raíz |
| Función de pago simulado | `npm run test:functions` | raíz |
| Lógica de la app | `npm run test:unit` | `frontend/` |
| Tipos y estilo | `npx tsc --noEmit` y `npm run lint` | `frontend/` |

## Estructura

| Carpeta | Contenido |
|---|---|
| `frontend/` | App móvil: React Native, Expo, TypeScript y NativeWind |
| `supabase/migrations/` | Esquema, permisos por fila (RLS) y funciones de la base de datos |
| `supabase/functions/` | Edge Function que simula el pago y la liberación |
| `supabase/tests/` | Pruebas pgTAP |

## Decisiones de arquitectura

- **La base de datos manda.** La app lee mediante RLS y solo modifica contratos a través de funciones SQL que validan el rol y el estado.
- **El dinero nunca lo mueve la app.** Solo la Edge Function puede retener o liberar fondos.
- **Cada cambio de estado deja un evento** que no se puede editar, y de ese evento salen las notificaciones.

## Límites conocidos

- La verificación de identidad y las disputas se registran, pero todavía no hay una pantalla para resolverlas.
- El resto de los límites del servidor está en [supabase/README.md](supabase/README.md).
