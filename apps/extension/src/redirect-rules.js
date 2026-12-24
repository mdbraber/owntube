export const RULE_IDS = [1, 2, 3, 4, 5, 6];

export const DEFAULT_SETTINGS = {
  instanceUrl: "",
  enabled: true,
  redirectMusic: false,
};

/**
 * Validates and normalizes an OwnTube instance base URL.
 * Accepts with or without trailing slash; defaults bare hosts to https://.
 * Returns null if the input is empty or not a valid http(s) URL.
 */
export function normalizeInstanceUrl(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  if (!parsed.hostname) return null;

  // Strip trailing slashes and any query/hash so we get a clean base URL.
  const pathname = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${pathname}`;
}

/**
 * Builds declarativeNetRequest rules that redirect YouTube navigations to
 * the configured OwnTube instance.
 *
 * Video short/embed/shorts/live URLs are normalized directly to /watch?v=<id>;
 * other YouTube paths (/@handle, /results, /feed/*, /playlist, etc.) are
 * forwarded as-is so OwnTube's middleware canonicalizes them and strips
 * tracking parameters.
 */
export function buildRedirectRules(instanceUrl, options = {}) {
  const { enabled = true, redirectMusic = false } = options;
  if (!enabled) return [];

  const base = normalizeInstanceUrl(instanceUrl);
  if (!base) return [];

  const rules = [
    {
      id: 1,
      priority: 3,
      action: {
        type: "redirect",
        redirect: {
          regexSubstitution: `${base}/watch?v=\\1&\\2`,
        },
      },
      condition: {
        regexFilter: "^https?://(?:www\\.)?youtu\\.be/([^/?#]+)\\?(.*)$",
        resourceTypes: ["main_frame"],
      },
    },
    {
      id: 2,
      priority: 2,
      action: {
        type: "redirect",
        redirect: {
          regexSubstitution: `${base}/watch?v=\\1\\2`,
        },
      },
      condition: {
        regexFilter: "^https?://(?:www\\.)?youtu\\.be/([^/?#]+)(.*)$",
        resourceTypes: ["main_frame"],
      },
    },
    {
      id: 3,
      priority: 3,
      action: {
        type: "redirect",
        redirect: {
          regexSubstitution: `${base}/watch?v=\\1&\\2`,
        },
      },
      condition: {
        regexFilter:
          "^https?://(?:www\\.|m\\.)?youtube(?:-nocookie)?\\.com/(?:shorts|embed|live|v|e)/([^/?#]+)\\?(.*)$",
        resourceTypes: ["main_frame"],
      },
    },
    {
      id: 4,
      priority: 2,
      action: {
        type: "redirect",
        redirect: {
          regexSubstitution: `${base}/watch?v=\\1\\2`,
        },
      },
      condition: {
        regexFilter:
          "^https?://(?:www\\.|m\\.)?youtube(?:-nocookie)?\\.com/(?:shorts|embed|live|v|e)/([^/?#]+)(.*)$",
        resourceTypes: ["main_frame"],
      },
    },
    {
      id: 5,
      priority: 1,
      action: {
        type: "redirect",
        redirect: {
          regexSubstitution: `${base}\\1`,
        },
      },
      condition: {
        regexFilter: "^https?://(?:www\\.|m\\.)?youtube\\.com(.*)$",
        resourceTypes: ["main_frame"],
      },
    },
  ];

  if (redirectMusic) {
    rules.push({
      id: 6,
      priority: 1,
      action: {
        type: "redirect",
        redirect: {
          regexSubstitution: `${base}\\1`,
        },
      },
      condition: {
        regexFilter: "^https?://music\\.youtube\\.com(.*)$",
        resourceTypes: ["main_frame"],
      },
    });
  }

  return rules;
}
