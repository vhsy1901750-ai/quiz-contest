// 2026-12-07 02:39 KST
export default function Footer() {
  const sha = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
  return (
    <footer className="mt-12 border-t py-4 text-center text-sm text-gray-500">
      <span data-testid="build-sha">{sha ? sha.slice(0, 7) : 'local'}</span>
      {' | '}
      <span data-testid="submitter">1939 박윤진</span>
    </footer>
  );
}
