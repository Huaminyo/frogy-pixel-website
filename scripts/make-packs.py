from PIL import Image, ImageDraw, ImageFont
import os
W,H=288,504
tiers=[
 ("common","COMMON",(132,204,22),(20,32,12),(217,249,157)),
 ("rare","RARE",(56,160,255),(10,24,42),(191,226,255)),
 ("epic","EPIC",(192,96,255),(32,14,48),(233,213,255)),
 ("legendary","LEGENDARY",(245,190,40),(42,30,6),(254,240,180)),
]
bold="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
mono="/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
def font(p,s): return ImageFont.truetype(p,s)
def center(d,y,text,f,fill,spacing=0):
    # simple letter spacing
    widths=[d.textlength(c,font=f)+spacing for c in text]
    x=(W-sum(widths)+spacing)/2
    for c,w in zip(text,widths):
        d.text((x,y),c,font=f,fill=fill); x+=w
# frog source frame
frog_ids={'common':17,'rare':27,'epic':2000,'legendary':11}
for slug,name,accent,dark,light in tiers:
    im=Image.new('RGB',(W,H),dark)
    d=ImageDraw.Draw(im,'RGBA')
    # subtle flat foil panels
    d.rectangle([0,0,W,H],fill=dark)
    d.polygon([(0,H),(110,0),(175,0),(65,H)],fill=(255,255,255,14))
    d.polygon([(150,H),(260,0),(288,0),(288,H)],fill=(255,255,255,8))
    # pixel grid dots sparse
    for y in range(36,H-30,24):
        for x in range(18,W-10,24):
            d.rectangle([x,y,x+2,y+2],fill=accent+(55,))
    # crimp seals
    for yy in [0,H-22]:
        d.rectangle([0,yy,W,yy+22],fill=(0,0,0,90))
        for x in range(0,W,12):
            d.line([(x,yy+3),(x+6,yy+19)],fill=accent+(150,),width=2)
            d.line([(x+6,yy+3),(x+12,yy+19)],fill=(255,255,255,45),width=1)
    # border
    d.rectangle([10,30,W-11,H-31],outline=accent,width=3)
    d.rectangle([16,36,W-17,H-37],outline=(255,255,255,70),width=1)
    center(d,48,"SERIES 01",font(mono,11),light,3)
    center(d,72,"FROGY",font(bold,42),(255,255,255),2)
    center(d,116,"PIXEL",font(bold,30),accent,8)
    # frog window
    x0,y0=60,162
    d.rectangle([x0-5,y0-5,x0+173,y0+173],fill=(0,0,0),outline=accent,width=3)
    frog=Image.open(f'/home/hatch/workspace/frogy-pixel/images/{frog_ids[slug]}.gif').convert('RGB').resize((168,168),Image.NEAREST)
    im.paste(frog,(x0,y0))
    d=ImageDraw.Draw(im,'RGBA')
    # tier band
    d.rectangle([54,352,W-54,386],fill=accent)
    center(d,359,name,font(bold,19),(8,10,8),3)
    center(d,398,"5 CARDS PER PACK",font(mono,15),(255,255,255),1)
    center(d,426,"ANIMATED NFT PACK",font(mono,10),light,2)
    # corner ticks
    for x,y in [(24,44),(W-30,44),(24,H-52),(W-30,H-52)]:
        d.rectangle([x,y,x+6,y+6],fill=accent)
    im=im.resize((W*4,H*4),Image.NEAREST)
    out=f'/home/hatch/workspace/frogy-pixel-website/public/packs/{slug}.webp'
    im.save(out,'WEBP',quality=92,method=6)
    print(out,os.path.getsize(out))
