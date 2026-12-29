import subprocess,pathlib,difflib
root=pathlib.Path(r'E:\GB_TEEN_SYSTEM_W24')
items=[
('I','17036ef45a9c10b383f736a4f4dd2fd31fd72c42','podrostok-za-kadrom-dvoynaya-zhizn'),
('II','0be11826ac4583ce7e80dceb25d17e60a938da76','podrostok-za-kadrom-roditelyam-posle-razoblacheniya'),
('III','2896b93a794c0af298d0e51d2298100db4ed9099','podrostok-za-kadrom-chto-delat-tserkvi'),
('IV','924c93360b5b39339a02aa99fdd4901b9bfdcd78','sovershennoletie-roditelskaya-vlast-chto-menyaetsya'),
('V','d329832f5bd764f226d248158775b6b60476ea6c','vzroslyy-rebenok-doma-dengi-pomoshch-posledstviya'),
('VI','c04c571dbf3e811b87a623c95d28635d801cb053','vzroslyy-rebenok-ushel-kontakt-pokayanie-vozvrashchenie'),
('VII','a80ca7300c31117141a895d3c0dbf61ab36777e4','vzroslaya-doch-otets-brak-soglasie-granitsy-vlasti')]
for part,sha,slug in items:
 p='src/content/articles/'+slug+'.mdx'
 src=subprocess.run(['git','-C',str(root),'show',sha+':'+p],capture_output=True,check=True).stdout.decode('utf8').replace('\r\n','\n').rstrip()
 current=(root/p).read_text('utf8').replace('\r\n','\n').rstrip()
 if part in ('IV','V','VI','VII'):src=src.replace('series: "teen-double-life"','series: "adult-children-family"')
 a=src.splitlines(); b=current.splitlines()
 d=list(difflib.unified_diff(a,b,n=0))
 print(part,'EXACT_WITH_ALLOWED_FRONTMATTER=',src==current,'LINES',len(a),len(b),'CHANGE_LINES',len(d))
 for line in d[:12]:print('   ',repr(line[:170]))

