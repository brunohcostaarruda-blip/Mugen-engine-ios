import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { inspectCharacterArchive, inspectStageArchive } from "./archive";

describe("character ZIP import", () => {
  it("chooses the character DEF instead of an earlier storyboard DEF and parses CMD", async () => {
    const zip = new JSZip();
    zip.file("kfm/intro.def", "[SceneDef]\nspr = intro.sff\nstartscene = 0");
    zip.file("kfm/kfm.def", "[Info]\nname = Kung Fu Man\nauthor = Elecbyte\n[Files]\nsprite = kfm.sff\nanim = kfm.air\ncmd = kfm.cmd");
    zip.file("kfm/kfm.cmd", ["[Command]", 'name = "QCF_x"', "command = ~D, DF, F, x"].join("\n"));
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = new File([bytes], "kfm.zip", { type: "application/zip" });
    const imported = await inspectCharacterArchive(file);
    expect(imported.definitionPath).toBe("kfm/kfm.def");
    expect(imported.definition.displayName).toBe("Kung Fu Man");
    expect(imported.commands?.commands[0].name).toBe("QCF_x");
    expect(imported.missingCharacterFiles).toEqual(["kfm.sff", "kfm.air"]);
  });
  it("loads character CNS state files and indexes their controllers", async () => {
    const zip = new JSZip();
    zip.file("fighter/f.def", "[Info]\nname = Test Fighter\n[Files]\nsprite = f.sff\nanim = f.air\ncns = f.cns");
    zip.file("fighter/f.cns", [
      "[Data]", "life = 900",
      "[Statedef 0]", "type = S", "anim = 0",
      "[State 0, Idle]", "type = ChangeAnim", "trigger1 = time = 0", "value = 0"
    ].join("\n"));
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = new File([bytes], "fighter.zip", { type: "application/zip" });
    const imported = await inspectCharacterArchive(file);
    expect(imported.stateDocuments).toHaveLength(1);
    expect(imported.stateDocuments[0].states[0].number).toBe(0);
    expect(imported.stateDocuments[0].states[0].controllers[0].type).toBe("changeanim");
  });

  it("inspects a stage ZIP and resolves its SFF dependency", async () => {
    const zip = new JSZip();
    zip.file("stage/hall.def", [
      "[Info]", "name = Hall", "author = Test",
      "[BGdef]", "spr = hall.sff",
      "[BG 0]", "type = normal", "spriteno = 0, 0", "start = 0, 0"
    ].join("\n"));
    // The parser can still report the missing binary dependency without decoding it.
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = new File([bytes], "stage.zip", { type: "application/zip" });
    const imported = await inspectStageArchive(file);
    expect(imported.definition.name).toBe("Hall");
    expect(imported.definition.backgrounds).toHaveLength(1);
    expect(imported.missingFiles).toEqual(["hall.sff"]);
  });

  it("rejects ambiguous ZIP paths that differ only by letter case", async () => {
    const zip = new JSZip();
    zip.file("Fighter.def", "[Info]\nname = One\n[Files]\nsprite = one.sff\nanim = one.air");
    zip.file("fighter.def", "[Info]\nname = Two\n[Files]\nsprite = two.sff\nanim = two.air");
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = new File([bytes], "duplicate.zip", { type: "application/zip" });
    await expect(inspectCharacterArchive(file)).rejects.toThrow("caminhos duplicados");
  });

  it("applies unsafe-path rejection to stage ZIP imports", async () => {
    const zip = new JSZip();
    zip.file("../hall.def", "[Info]\nname = Hall\n[BGdef]\nspr = hall.sff\n[BG 0]\nspriteno = 0, 0");
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = new File([bytes], "unsafe-stage.zip", { type: "application/zip" });
    await expect(inspectStageArchive(file)).rejects.toThrow("caminho inseguro");
  });

});
