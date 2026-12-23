/**
 * Vercel Serverless Function: /api/config
 *
 * Reads and updates `config.js` directly in your GitHub repository so that
 * changes made in admin.html apply globally across all devices and browsers.
 *
 * Required Vercel Environment Variables:
 *   GITHUB_TOKEN  - GitHub Personal Access Token (Contents: Read & Write)
 *   GITHUB_OWNER  - GitHub username or org (e.g. "myname")
 *   GITHUB_REPO   - Repository name (e.g. "pine-hotel")
 *   ADMIN_PIN     - Manager passcode for admin.html (recommended)
 * Optional:
 *   GITHUB_BRANCH - Branch name (defaults to "main")
 */

function parseConfigJs(fileText) {
  const marker = "window.DEFAULT_HOTEL_CONFIG";
  const idx = fileText.indexOf(marker);
  if (idx === -1) {
    throw new Error("Could not find DEFAULT_HOTEL_CONFIG in config.js");
  }
  const eqIdx = fileText.indexOf("=", idx);
  if (eqIdx === -1) {
    throw new Error("Invalid DEFAULT_HOTEL_CONFIG assignment in config.js");
  }
  let jsonPart = fileText.slice(eqIdx + 1).trim();
  if (jsonPart.endsWith(";")) {
    jsonPart = jsonPart.slice(0, -1).trim();
  }
  // config.js uses JS object literal or JSON; try JSON.parse first, then Function fallback
  try {
    return JSON.parse(jsonPart);
  } catch {
    return new Function(`"use strict"; return (${jsonPart});`)();
  }
}

function buildConfigJs(cfg) {
  return [
    'window.PINE_STORAGE_KEY = "pine_hotel_site_data_v1";',
    'window.PINE_REVIEWS_KEY = "pine_hotel_guest_reviews_v1";',
    "",
    `window.DEFAULT_HOTEL_CONFIG = ${JSON.stringify(cfg, null, 2)};`,
    ""
  ].join("\n");
}

function getGitHubSettings() {
  return {
    token: process.env.GITHUB_TOKEN || "",
    owner: process.env.GITHUB_OWNER || "",
    repo: process.env.GITHUB_REPO || "",
    branch: process.env.GITHUB_BRANCH || "main",
    adminPin: process.env.ADMIN_PIN || ""
  };
}

function githubHeaders(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "pine-hotel-admin-sync"
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchRepoConfigFile({ token, owner, repo, branch }) {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/config.js?ref=${encodeURIComponent(branch)}`;
  const resp = await fetch(url, {
    headers: githubHeaders(token),
    cache: "no-store"
  });

  if (resp.status === 404) {
    return { exists: false, sha: null, config: null };
  }
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`GitHub read failed (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  const decoded = Buffer.from(data.content || "", "base64").toString("utf8");
  const config = parseConfigJs(decoded);
  return { exists: true, sha: data.sha, config };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  const gh = getGitHubSettings();

  if (req.method === "GET") {
    if (!gh.owner || !gh.repo) {
      return res.status(501).json({
        ok: false,
        configured: false,
        error: "GITHUB_OWNER and GITHUB_REPO are not set in Vercel environment variables."
      });
    }

    try {
      const file = await fetchRepoConfigFile(gh);
      if (!file.exists || !file.config) {
        return res.status(404).json({ ok: false, error: "config.js not found in repository." });
      }
      const safeConfig = { ...file.config };
      delete safeConfig.adminPin;
      return res.status(200).json({ ok: true, configured: true, config: safeConfig });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }

  if (req.method === "POST") {
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ ok: false, error: "Invalid JSON body." });
      }
    }
    if (!body || typeof body !== "object") {
      return res.status(400).json({ ok: false, error: "Missing request body." });
    }

    const expectedPin = gh.adminPin || "pine2026";
    const providedPin = String(body.pin || "").trim();
    if (!providedPin || providedPin !== expectedPin) {
      return res.status(401).json({ ok: false, error: "Incorrect passcode." });
    }

    if (body.action === "verify") {
      return res.status(200).json({
        ok: true,
        verified: true,
        configured: Boolean(gh.token && gh.owner && gh.repo)
      });
    }

    if (!gh.token || !gh.owner || !gh.repo) {
      return res.status(501).json({
        ok: false,
        configured: false,
        error: "Missing GITHUB_TOKEN, GITHUB_OWNER, or GITHUB_REPO in Vercel environment variables."
      });
    }

    if (!body.config || typeof body.config !== "object") {
      return res.status(400).json({ ok: false, error: "Missing config payload." });
    }

    try {
      const current = await fetchRepoConfigFile(gh);
      const nextConfig = { ...body.config };
      if (gh.adminPin) {
        // Keep the PIN out of config.js when ADMIN_PIN env var is used
        nextConfig.adminPin = "";
      }

      const fileContent = buildConfigJs(nextConfig);
      const putUrl = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/config.js`;
      const putResp = await fetch(putUrl, {
        method: "PUT",
        headers: {
          ...githubHeaders(gh.token),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: "Update Pine Hotel config from Admin Dashboard",
          content: Buffer.from(fileContent, "utf8").toString("base64"),
          branch: gh.branch,
          ...(current.sha ? { sha: current.sha } : {})
        })
      });

      if (!putResp.ok) {
        const errText = await putResp.text();
        return res.status(putResp.status).json({
          ok: false,
          error: `GitHub commit failed (${putResp.status}): ${errText}`
        });
      }

      const result = await putResp.json();
      return res.status(200).json({
        ok: true,
        message: "Published to GitHub! Live for all visitors.",
        commitSha: result.commit?.sha || null
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ ok: false, error: "Method not allowed." });
};
