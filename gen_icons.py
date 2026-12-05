import re,json,pathlib
names="layout-grid music play pause skip-forward skip-back calendar sun moon cloud cloud-sun cloud-rain cloud-snow cloud-lightning cloud-fog cloud-drizzle square-check-big download trash-2 activity battery-medium battery-charging sliders-horizontal sparkles chevron-left chevron-right plus x timer rotate-ccw search settings monitor palette panel-bottom panel-top grid-2x2 pin calendar-days archive lock volume-2 wifi bluetooth file folder notebook-pen arrow-up arrow-down power chevron-up gauge globe wifi-off hard-drive battery-full volume-1 volume-x clock calendar-range hourglass earth alarm-clock watch calculator clipboard sunrise sunset moon-star newspaper banknote link folders scissors smile dices user-round ethernet-port log-out moon refresh-cw image music-2 monitor-down pin-off grip file-text house cable".split()
out={}
for n in names:
    s=pathlib.Path(f'node_modules/lucide-static/icons/{n}.svg').read_text()
    body=re.search(r'<svg[^>]*>(.*)</svg>',s,re.S).group(1)
    out[n]=' '.join(body.split())
pathlib.Path('src/ui/icons.js').write_text("// Ikoner från Lucide (ISC-licens)\nwindow.ICONS="+json.dumps(out)+";\n")
from PIL import Image,ImageDraw
S=512
g=Image.new('RGB',(S,S))
for y in range(S):
    for x in range(0,S,1):
        t=(x+y)/(2*S); g.putpixel((x,y),(int(40+t*0),int(70+(1-t)*10+t*130),int(210+t*45)))
m=Image.new('L',(S,S),0); ImageDraw.Draw(m).rounded_rectangle([16,16,S-16,S-16],110,fill=255)
im=Image.new('RGBA',(S,S)); im.paste(g,(0,0),m); d=ImageDraw.Draw(im)
d.rounded_rectangle([70,300,442,410],40,fill=(255,255,255,235))
for i,c in enumerate([(255,92,138),(255,176,32),(34,197,94)]):
    x=105+i*110; d.rounded_rectangle([x,318,x+74,392],18,fill=c)
im.save('src/icon.png'); im.save('src/icon.ico',sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
