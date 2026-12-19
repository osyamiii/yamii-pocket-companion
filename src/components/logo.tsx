const ASCII = `██╗   ██╗ █████╗ ███╗   ███╗██╗██╗
╚██╗ ██╔╝██╔══██╗████╗ ████║██║██║
 ╚████╔╝ ███████║██╔████╔██║██║██║
  ╚██╔╝  ██╔══██║██║╚██╔╝██║██║██║
   ██║   ██║  ██║██║ ╚═╝ ██║██║██║
   ╚═╝   ╚═╝  ╚═╝╚═╝     ╚═╝╚═╝╚═╝`;

export function Logo() {
  return (
    <div>
      <pre className="logo-ascii" aria-label="YAMII">
        {ASCII}
      </pre>
      <div className="logo-meta">V4 · Referral Monitor</div>
    </div>
  );
}
