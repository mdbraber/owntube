import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://owntube.org",
  trailingSlash: "always",
  integrations: [
    starlight({
      title: "OwnTube",
      description:
        "A self-hosted YouTube client for the web, Apple TV, Android TV, Fire TV, iPhone and iPad.",
      logo: {
        light: "./src/assets/logo-light.svg",
        dark: "./src/assets/logo.svg",
        alt: "OwnTube",
      },
      favicon: "/favicon.svg",
      head: [
        { tag: "link", attrs: { rel: "apple-touch-icon", href: "/apple-touch-icon.png" } },
      ],
      social: [
        { icon: "github", label: "GitHub", href: "https://github.com/mdbraber/owntube" },
      ],
      editLink: {
        baseUrl: "https://github.com/mdbraber/owntube/edit/main/site/",
      },
      lastUpdated: true,
      customCss: ["@fontsource-variable/inter", "./src/styles/docs.css"],
      sidebar: [
        {
          label: "Getting started",
          items: [
            { label: "Introduction", slug: "docs" },
            { slug: "docs/how-it-works" },
            { slug: "docs/requirements" },
            { slug: "docs/installation" },
          ],
        },
        {
          label: "Running a server",
          items: [
            { slug: "docs/reverse-proxy" },
            { slug: "docs/configuration" },
            { slug: "docs/updates-and-backups" },
            { slug: "docs/troubleshooting" },
          ],
        },
        {
          label: "Using OwnTube",
          items: [
            { slug: "docs/home-page" },
            { slug: "docs/subscriptions" },
            { slug: "docs/recommendations" },
            { slug: "docs/playback" },
            { slug: "docs/accounts-and-data" },
          ],
        },
        {
          label: "Apps",
          items: [{ slug: "docs/tv" }, { slug: "docs/iphone-and-ipad" }],
        },
        {
          label: "Integrations",
          items: [
            { slug: "docs/podcast-feeds" },
            { slug: "docs/hooks-and-webhooks" },
            { slug: "docs/api-tokens" },
          ],
        },
        {
          label: "Reference",
          items: [{ slug: "docs/environment-variables" }, { slug: "docs/development" }],
        },
      ],
    }),
  ],
});
