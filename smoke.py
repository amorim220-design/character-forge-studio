from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import json,struct,shutil
from tempfile import TemporaryDirectory

def triangle():
    data=struct.pack('<9f',-1,-1,0,1,-1,0,0,1,0)
    doc=dict(asset=dict(version="2.0"),scene=0,scenes=[dict(nodes=[0])],
             nodes=[dict(mesh=0)],meshes=[dict(primitives=[dict(attributes=dict(POSITION=0))])],
             buffers=[dict(byteLength=36)],bufferViews=[dict(buffer=0,byteLength=36)],
             accessors=[dict(bufferView=0,componentType=5126,count=3,type="VEC3",min=[-1,-1,0],max=[1,1,0])])
    js=json.dumps(doc).encode()
    js+=b' '*(-len(js)%4)
    return struct.pack('<4sIII4s',b'glTF',2,28+len(js)+36,len(js),b'JSON')+js+struct.pack('<I4s',36,b'BIN\0')+data

with sync_playwright() as p, TemporaryDirectory() as folder:
    browser=p.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader","--no-sandbox"])
    page=browser.new_page()
    page.on('pageerror',lambda e:print(e))
    page.context.set_offline(True)
    page.goto(Path('dist/CharacterForge.html').resolve().as_uri())
    page.wait_for_selector("canvas",timeout=8000)
    page.select_option('#clip',label='Marcha')
    page.click('#side')
    page.select_option('#size',label='256')
    def export(button,size):
        with page.expect_download(timeout=15000) as download:
            page.click(button)
        path=Path(folder)/'test.png'
        download.value.save_as(path)
        im=Image.open(path).convert('RGBA')
        assert im.size==(size,size) and im.getpixel((0,0))[3]==0 and im.getbbox()
        x,y,r,b=im.getbbox()
        assert min(x,y,size-r,size-b)>0
        print(button,im.size,im.getbbox())
        return im
    downloads=[]
    page.on('download',lambda d:downloads.append(d))
    sheet=export('#sheet',1024)
    page.wait_for_timeout(500)
    assert len(downloads)>=2, downloads
    meta_path=Path(folder)/'sheet.json'
    downloads[-1].save_as(meta_path)
    meta=json.loads(meta_path.read_text())
    assert meta['frames']==16 and meta['columns']==4 and len(meta['rects'])==16
    assert 0<meta['anchor']['y']<1 and meta['fps']>0
    print('sheet json',meta['clip'],meta['fps'],meta['anchor'])
    assert len({sheet.crop((256*i,0,256*(i+1),256)).tobytes() for i in range(4)})>1
    page.set_input_files('#file',dict(name='triangle.glb',mimeType='model/gltf-binary',buffer=triangle()))
    page.wait_for_selector('text=triangle.glb',timeout=5000)
    export('#still',256)
    import sys
    if len(sys.argv) > 1:
        asset = Path(sys.argv[1]).resolve()
        page.set_input_files("#file", asset)
        page.wait_for_function("name => document.querySelector('#model').textContent === name", arg=asset.name)
        page.click("#jOpen")
        dot=page.locator('[data-joint="CotoveloD"]')
        box=dot.bounding_box()
        page.mouse.move(box["x"]+9,box["y"]+9)
        page.mouse.down()
        page.mouse.move(box["x"]+16,box["y"]+14,steps=3)
        page.mouse.up()
        assert dot.bounding_box()["x"] > box["x"]+4
        page.click("#jConfirm")
        assert "CMU 02_01" in page.inner_text("#source")
        page.click("#front")
        assert page.locator("#clip option").count()==7
        page.click("#bones")
        export("#still",256)
        with page.expect_download(timeout=45000) as output:
            page.click("#glb")
        result=Path(folder)/"rigged.glb"
        output.value.save_as(result)
        page.set_input_files("#file",result)
        page.wait_for_selector("text=rigged.glb")
        assert int(page.inner_text("#report").split()[0]) in (21,36)
        assert page.locator("#clip option").count()==7
        page.select_option("#clip",label="Corrida")
        page.click("#side")
        export("#still",256)
    page.set_viewport_size({'width':390,'height':844})
    page.wait_for_timeout(300)
    assert page.locator('canvas').first.bounding_box()['width']>0
    print('mobile 390px ok')
    browser.close()
