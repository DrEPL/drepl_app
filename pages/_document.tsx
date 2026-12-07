import { Html, Head, Main, NextScript } from "next/document";
import type { DocumentProps } from "next/document";

// `_document` has no router context, so the active locale is read from
// `__NEXT_DATA__`. Hardcoding lang="fr" made every /en/... page declare French,
// which contradicts the hreflang="en" entries of the sitemap.
export default function Document(props: DocumentProps) {
  const { locale, defaultLocale } = props.__NEXT_DATA__;
  const lang = locale ?? defaultLocale ?? "fr";

  return (
    <Html lang={lang} data-scroll-behavior="smooth">
      <Head>
        <meta charSet="utf-8" />
        <meta name="theme-color" content="#0D1117" />
      </Head>
      <body className="antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
