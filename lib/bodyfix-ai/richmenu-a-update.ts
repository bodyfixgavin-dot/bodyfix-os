/**
 * BodyFix A: image-specific click map (2500x1686).
 * Clone the live A menu only after verifying both existing B/C switch actions.
 * Never change B/C menu definitions or aliases here.
 */
export type AMenuArea = {
  bounds: { x: number; y: number; width: number; height: number };
  action: { type: string; [key: string]: unknown };
};

const box = (x: number, y: number, width: number, height: number) =>
  ({ x, y, width, height });

function postback(bounds: AMenuArea["bounds"], label: string, service: string, displayText: string): AMenuArea {
  return {
    bounds,
    action: { type: "postback", label, data: "action=service&service=" + service, displayText }
  };
}
function message(bounds: AMenuArea["bounds"], label: string, text: string): AMenuArea {
  return { bounds, action: { type: "message", label, text } };
}

export function buildReplacementAAreas(existingAreas: AMenuArea[]): AMenuArea[] {
  if (!Array.isArray(existingAreas) || existingAreas.length < 4) {
    throw new Error("目前 A 頁熱區資料異常，停止更新");
  }

  const tab = (alias: string) => {
    const items = existingAreas.filter(a =>
      a?.action?.type === "richmenuswitch" && a.action.richMenuAliasId === alias
    );
    if (items.length !== 1) throw new Error("找不到唯一的 " + alias + " 頁籤，停止更新");
    return items[0];
  };
  const b = tab("bodyfix-b");
  const c = tab("bodyfix-c");

  // Only relocate the original tab controls to the new image's exact tab bounds.
  // Their action, alias, and data are preserved unchanged.
  return [
    { bounds: box(833, 0, 834, 165), action: { ...b.action } },
    { bounds: box(1667, 0, 833, 165), action: { ...c.action } },
    postback(box(25, 456, 1225, 748), "肌筋膜整理", "body-reset", "我想了解肌筋膜整理"),
    postback(box(1260, 456, 1215, 748), "骨盆核心整理", "pelvic-core", "我想了解骨盆核心整理"),
    postback(box(15, 1220, 610, 400), "私人教練課", "personal-training", "我想了解私人教練課"),
    message(box(638, 1220, 610, 400), "放鬆按摩", "我想了解放鬆按摩（60 分鐘 NT$1,600）"),
    message(box(1262, 1220, 600, 400), "其他個人服務", "我想了解紫微斗數或塔羅占卜"),
    message(box(1875, 1220, 604, 400), "詢問服務", "我不確定適合哪項服務，想請 Gavin 建議")
  ];
}
