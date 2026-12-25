import type { LiveSettings } from "./live-types";
import { rotationScenes } from "./scenes";

/**
 * Configurações que podem ir para o telão. O JSON do telão é aberto a quem
 * tem o código do evento, então rascunhos não podem ir junto: cenas fora do
 * ar ou do rodízio (ex.: o texto da premiação) e o link de uma câmera desligada.
 */
export function publicSettings(settings: LiveSettings): LiveSettings {
  const { scenes, camera } = settings;
  return {
    ...settings,
    mesaNotice: null,
    scenes: { ...scenes, items: scenes.rotation.on ? rotationScenes(scenes) : scenes.items.filter((s) => s.id === scenes.activeId) },
    camera: camera.enabled ? camera : { ...camera, url: "", label: "" },
  };
}
