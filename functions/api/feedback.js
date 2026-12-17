const REPO_OWNER = "OCxeRu2951";
const REPO_NAME  = "Nexus-DiscordBot";

// Cloudflare Turnstile（ボット判定）。サイトキーは公開値、シークレットキーはサーバーのみ
// どちらも Cloudflare Pages の環境変数（TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY）に登録する
const SITEVERIFY_URL     = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const SITEVERIFY_TIMEOUT = 10000;
const TOKEN_MAX          = 2048;

const TYPE_MAP = {
  bug:     { label: "bug",         prefix: "Bug Report",        color: "d73a4a" },
  feature: { label: "enhancement", prefix: "Feature Request",    color: "a2eeef" },
  other:   { label: "feedback",    prefix: "Feedback",           color: "e4e669" },
};

// 送信はこのサイトのフォームからだけ受け付けるため、他サイト向けの CORS ヘッダーは付けない
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type":  "application/json",
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Turnstile のトークンを Siteverify API で確認する。
 * @returns {Promise<boolean>}
 */
async function verifyTurnstile(token, secret, remoteip) {
  if (typeof token !== "string" || !token || token.length > TOKEN_MAX) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SITEVERIFY_TIMEOUT);
  try {
    const res = await fetch(SITEVERIFY_URL, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ secret, response: token, remoteip: remoteip ?? undefined }),
      signal:  controller.signal,
    });
    const result = await res.json();
    if (!result.success) {
      console.warn("[feedback] Turnstile rejected:", result["error-codes"]);
    }
    return result.success === true;
  } catch (err) {
    console.error("[feedback] Turnstile verification error:", err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// フォームが Turnstile を表示するためのサイトキー（公開値）を返す
export async function onRequestGet(ctx) {
  return json({ turnstileSiteKey: ctx.env.TURNSTILE_SITE_KEY || null });
}

export async function onRequestPost(ctx) {
  const { request, env } = ctx;

  // 送信元の確認: ブラウザがこのサイトのページから送ったものだけを通す
  // （Origin は偽装できるため、これだけでは防げない。ボットの判定は Turnstile で行う）
  const origin = request.headers.get("Origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return json({ error: "Forbidden" }, 403);
  }

  // GITHUB_TOKEN チェック
  if (!env.GITHUB_TOKEN) {
    console.error("[feedback] GITHUB_TOKEN is not set");
    return json({ error: "Server misconfigured" }, 500);
  }

  // Turnstile の鍵が無い間は受け付けない（確認なしで公開 Issue を作れる状態に戻さないため）
  if (!env.TURNSTILE_SECRET_KEY) {
    console.error("[feedback] TURNSTILE_SECRET_KEY is not set");
    return json({ error: "Feedback is temporarily unavailable" }, 503);
  }

  // リクエストボディのパース
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const { content } = body;
  // Issue の本文に入るため、言語と種類は決まった値だけにする
  const lang = body.lang === "en" ? "en" : "ja";
  const type = Object.hasOwn(TYPE_MAP, body.type) ? body.type : "other";

  // バリデーション
  if (!content || typeof content !== "string" || !content.trim()) {
    return json({ error: "Empty content" }, 400);
  }
  if (content.length > 1000) {
    return json({ error: "Content too long (max 1000)" }, 400);
  }

  // ボットの判定（内容の確認の後に行う。トークンは1回しか使えないため）
  const human = await verifyTurnstile(
    body.turnstileToken,
    env.TURNSTILE_SECRET_KEY,
    request.headers.get("CF-Connecting-IP"),
  );
  if (!human) {
    return json({ error: "Verification failed" }, 403);
  }

  const t   = TYPE_MAP[type];
  const now = new Date().toISOString();

  // 公開リポジトリに投稿されるため、@ の直後にゼロ幅スペースを入れて
  // 本文の @ユーザー名 で GitHub の通知が飛ばないようにする（見た目は変わらない）
  const safeContent = content.replace(/@(?=[A-Za-z0-9])/g, "@\u200b");

  // Issue タイトル（最大72文字）
  const shortContent = safeContent.slice(0, 60) + (safeContent.length > 60 ? "..." : "");
  const title        = `[${t.prefix}] ${shortContent}`;

  // Issue 本文
  const issueBody = [
    `## ${t.prefix}`,
    "",
    "### 内容 / Content",
    "",
    safeContent,
    "",
    "---",
    "",
    "| Key | Value |",
    "|---|---|",
    `| **Source**   | Nexus Pages — Feedback Form |`,
    `| **Language** | ${lang} |`,
    `| **Type**     | ${type} |`,
    `| **Date**     | ${now} |`,
  ].join("\n");

  // GitHub Issues API
  const res = await fetch(
    `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/issues`,
    {
      method:  "POST",
      headers: {
        "Authorization":        `Bearer ${env.GITHUB_TOKEN}`,
        "Content-Type":         "application/json",
        "Accept":               "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent":           "Nexus-Pages-Feedback/1.0",
      },
      body: JSON.stringify({
        title,
        body:   issueBody,
        labels: [t.label],
      }),
    },
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    console.error("[feedback] GitHub API error:", res.status, err);

    // レートリミット
    if (res.status === 403 || res.status === 429) {
      return json({ error: "Rate limited. Please try again later." }, 429);
    }
    // 認証エラー
    if (res.status === 401) {
      return json({ error: "GitHub authentication failed" }, 500);
    }

    return json({ error: "Failed to create issue" }, 500);
  }

  const issue = await res.json();

  return json({
    ok:        true,
    issue_url: issue.html_url,
    issue_number: issue.number,
  });
}
