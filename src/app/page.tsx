const COMMANDS = `git switch -c fix-api-keys
git apply /path/to/api-key-fix.patch
npm ci
npm test
git add -A
git commit -m "fix: secure API key storage"
git push -u origin fix-api-keys`;

export default function HomePage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-slate-950">Doraemon API key fix</h1>
      <p className="mt-3 text-slate-700">
        Encrypts saved API keys and removes the Fish Audio key from the app. Made for v1.1.33.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a
          href="/api-key-fix.patch"
          download
          className="rounded-lg bg-sky-700 px-4 py-2.5 font-medium text-white hover:bg-sky-800"
        >
          Download patch
        </a>
        <a
          href="/api-key-fix.zip"
          download
          className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-900 hover:bg-slate-50"
        >
          Download changed files (ZIP)
        </a>
      </div>

      <h2 className="mt-10 text-lg font-semibold text-slate-950">Before you release</h2>
      <p className="mt-2 text-slate-700">
        Revoke the old Fish Audio key and delete the <code>VITE_FISH_API_KEY</code> secret on GitHub.
        APKs you have already published may still contain it.
      </p>

      <h2 className="mt-8 text-lg font-semibold text-slate-950">Apply the patch</h2>
      <p className="mt-2 text-slate-700">Run this inside your repo, then open a pull request.</p>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-4 text-sm leading-6 text-slate-100">
        {COMMANDS}
      </pre>
      <p className="mt-4 text-slate-700">
        Using the ZIP instead? Extract it over your repo folder and replace the existing files.
      </p>
    </main>
  );
}
