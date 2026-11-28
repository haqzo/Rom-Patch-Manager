import ctrmap.formats.generic.collada.DAE;
import ctrmap.formats.generic.interchange.CMIFTextureFormat;
import ctrmap.formats.ntr.nitroreader.nsbmd.NSBMD;
import ctrmap.formats.ntr.nitrowriter.nsbmd.NSBMDWriter;
import ctrmap.formats.ntr.nitrowriter.nsbmd.NSBMDExportSettings;
import ctrmap.formats.ntr.nitrowriter.common.NNSWriterLogger;
import ctrmap.renderer.scene.metadata.ReservedMetaData;
import ctrmap.renderer.scene.model.Model;
import ctrmap.renderer.scene.texturing.Material;
import ctrmap.renderer.scene.texturing.Texture;
import ctrmap.renderer.scenegraph.G3DResource;
import java.nio.file.*;
import java.awt.image.BufferedImage;
import java.util.HashSet;
import java.util.Set;
import javax.imageio.ImageIO;
import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

/** One conversion per JVM. Uses CTRMap's native importer, writer and reader, not a custom NSBMD writer. */
public class CTRMapBatch {
    static void require(boolean condition, String reason) {
        if (!condition) throw new IllegalStateException(reason);
    }
    static class StrictLogger implements NNSWriterLogger {
        public void out(String s) { System.out.println(s); }
        public void err(String s) { throw new IllegalStateException("CTRMap writer: " + s); }
    }
    static void checkContainer(byte[] b) {
        require(b.length >= 24, "truncated BMD0");
        ByteBuffer v = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
        require(new String(b,0,4,StandardCharsets.US_ASCII).equals("BMD0"), "not BMD0");
        require(Short.toUnsignedInt(v.getShort(4)) == 0xFEFF, "wrong byte order");
        require(v.getInt(8)==b.length, "declared file size mismatch");
        int h=Short.toUnsignedInt(v.getShort(12)), n=Short.toUnsignedInt(v.getShort(14));
        require(h==16 && n==2 && h+4*n<=b.length,"expected exactly two NSBMD blocks");
        Set<String> kinds=new HashSet<>();
        int lastEnd=h+4*n;
        for(int i=0;i<n;i++) {
            int p=v.getInt(h+i*4);
            require(p>=lastEnd && p<=b.length-8,"invalid/overlapping block offset");
            int size=v.getInt(p+4);
            require(size>=8 && size<=b.length-p,"invalid block size");
            kinds.add(new String(b,p,4,StandardCharsets.US_ASCII)); lastEnd=p+size;
        }
        require(kinds.contains("MDL0") && kinds.contains("TEX0"), "missing model or embedded texture block");
    }
    static void checkResource(G3DResource res) {
        require(res.models.size()==1,"expected one imported model; got "+res.models.size());
        require(res.textures.size()==1,"expected one texture; got "+res.textures.size());
        Model mdl=res.models.get(0);
        require(!mdl.meshes.isEmpty(),"no meshes imported");
        Texture tex=res.textures.get(0);
        require(tex.width==128 && tex.height==128,"unexpected imported texture dimensions");
        boolean bound=false;
        for(Material mat:mdl.materials) {
            for(ctrmap.renderer.scene.texturing.TextureMapper mapper:mat.textures) {
                require(tex.name.equals(mapper.textureName),"unresolved material texture: "+mapper.textureName);
                bound=true;
            }
        }
        require(bound,"no material binds the imported texture");
    }
    static void inspect(byte[] data) {
        checkContainer(data);
        NSBMD bmd = new NSBMD(data);
        require(bmd.MDL0!=null && bmd.TEX0!=null,"CTRMap reader could not reopen both blocks");
        require(bmd.TEX0.textures.size()==1,"expected one embedded texture");
        require(bmd.TEX0.palettes.size()==1,"expected one embedded palette");
        String fmt=bmd.TEX0.textures.get(0).getFormat().name();
        require(fmt.equals("IDX8") || fmt.equals("IDX4") || fmt.equals("IDX2"),"not a High Color indexed export: "+fmt);
        checkResource(bmd.toGeneric());
        System.out.println("VALIDATED: BMD0 MDL0 TEX0; one model, one 128x128 texture, one palette; "+fmt+"; bytes="+data.length);
    }
    public static void main(String[] args) throws Exception {
        if(args.length==2 && args[0].equals("--inspect")) { inspect(Files.readAllBytes(Paths.get(args[1]))); return; }
        if(args.length!=3) throw new IllegalArgumentException("Usage: CTRMapBatch input.dae texture.png output.nsbmd");
        Path dae=Paths.get(args[0]), png=Paths.get(args[1]), out=Paths.get(args[2]);
        require(!Files.exists(out),"output already exists: "+out);
        BufferedImage im=ImageIO.read(png.toFile());
        require(im!=null && im.getWidth()==128 && im.getHeight()==128,"PNG must be 128x128");
        Set<Integer> colors=new HashSet<>();
        for(int y=0;y<im.getHeight();y++) for(int x=0;x<im.getWidth();x++) {
            int rgb=im.getRGB(x,y); require((rgb>>>24)==255,"unexpected transparent PNG pixel"); colors.add(rgb);
        }
        require(colors.size()<=256,"PNG has more than 256 colours");
        G3DResource res=new DAE(dae.toFile()).toGeneric();
        checkResource(res);
        for(Texture tex:res.textures) {
            tex.metaData.putValue(ReservedMetaData.DESIRED_TEX_FORMAT, CMIFTextureFormat.REDUCED_COLOR.ordinal());
            tex.metaData.putValue(ReservedMetaData.TEX_AS_LUT,1);
            require(ReservedMetaData.getDesiredTextureFormat(tex.metaData,CMIFTextureFormat.AUTO)==CMIFTextureFormat.REDUCED_COLOR,"metadata format mismatch");
            require(ReservedMetaData.isLUT(tex),"metadata LUT mismatch");
            System.out.println("Texture "+tex.name+": High Color + Lookup Table, "+colors.size()+" source colours");
        }
        // Models+textures, prefer vertex colours, no polystrips, joints as visibility groups,
        // omit unused textures. One texture per V6 model; does not change model geometry.
        NSBMDExportSettings settings=new NSBMDExportSettings(true,true,true,false,-1,true,true);
        byte[] data=new NSBMDWriter(res,settings,new StrictLogger()).writeToMemory();
        require(data!=null,"CTRMap writer returned null");
        inspect(data);
        Files.write(out,data,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE);
    }
}
