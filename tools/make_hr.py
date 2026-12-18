"""Jana hr/index.html daripada app/index.html (halaman HR sendiri untuk Add to Home Screen iPhone).
Jalankan selepas setiap kemas kini app/index.html:  python3 tools/make_hr.py"""
import re, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
s = open(os.path.join(root, "app/index.html")).read()
# buang skrip tukar ikon (HR kini halaman sendiri)
s = re.sub(r'  <script>\n    // (HR & staf guna fail yang sama|mod HR ada halaman sendiri).*?</script>\n', '', s, flags=re.S)
s = s.replace('<meta charset="utf-8" />', '<meta charset="utf-8" />\n  <base href="../app/" />', 1)
s = s.replace('<title>ClockIn</title>', '<title>ClockIn HR</title>')
s = s.replace('content="ClockIn" />', 'content="ClockIn HR" />')
s = s.replace('<meta name="theme-color" content="#0B4F4A" />', '<meta name="theme-color" content="#1E3A8A" />')
s = s.replace('href="manifest-staff.json"', 'href="/rzib-download/hr/manifest.json"')
s = s.replace('href="icons/icon-staff-180.png"', 'href="/rzib-download/app/icons/icon-hr-180.png"')
s = s.replace('href="icons/icon-staff-192.png"', 'href="/rzib-download/app/icons/icon-hr-192.png"')
s = s.replace('  <link rel="stylesheet"', '''  <script>
    // pastikan app berjalan dalam mod HR
    if (!/[?&]mode=hr\\b/.test(location.search)) history.replaceState(null, "", location.pathname + "?mode=hr" + location.hash);
  </script>
  <link rel="stylesheet"''', 1)
assert '<base href="../app/"' in s and 'hr/manifest.json' in s
open(os.path.join(root, "hr/index.html"), "w").write(s)
print("hr/index.html dijana")
