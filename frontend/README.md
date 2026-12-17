# Kiwi (app móvil)

App de Kiwi con React Native, Expo y NativeWind. La visión general del proyecto está en el [README principal](../README.md).

## Environment variables

The app talks to Supabase through two public variables (set them in your shell or in a local `.env` file, never commit real values):

| Variable | Where to get it |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Local: `API_URL` from `npx supabase status` (run at the repo root). Hosted: Project Settings > API > Project URL. |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Local: `ANON_KEY` (or the publishable key) from `npx supabase status`. Hosted: Project Settings > API. Use only the anon/publishable key, never the `service_role` key. |

The app throws a clear error at startup if either is missing. Auth emails (signup confirmation and password reset) use a 6-digit code; locally they appear in Mailpit (`MAILPIT_URL` from `npx supabase status`).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo
