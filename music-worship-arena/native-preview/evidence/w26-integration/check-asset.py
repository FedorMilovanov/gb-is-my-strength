import pathlib,hashlib,json,sys
dist=pathlib.Path('dist')
source=pathlib.Path('music-worship-arena/music/psalms/img/walter-1524-frame-0013.jpg')
digest=hashlib.sha256(source.read_bytes()).hexdigest()
assert digest=='9236546bd4af1dc3581cc334ca609b1e54282187df20a3b415abc7f535de4e97'
files=list(p for p in dist.rglob('*') if p.is_file())
hits=[p.relative_to(dist).as_posix() for p in files if 'walter-1524' in p.name.lower() or (p.stat().st_size==source.stat().st_size and hashlib.sha256(p.read_bytes()).hexdigest()==digest)]
references=[p.relative_to(dist).as_posix() for p in files if p.suffix.lower() in {'.html','.xml','.txt','.js','.json','.css'} and b'walter-1524-frame-0013.jpg' in p.read_bytes()]
result={'dist_files':len(files),'asset_sha256':digest,'asset_copies':hits,'references':references,'passed':not hits and not references}
pathlib.Path(sys.argv[1]).write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n')
print(json.dumps(result));assert result['passed']
