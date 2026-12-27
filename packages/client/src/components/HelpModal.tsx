interface Props {
  onClose: () => void;
}

const TAI_TABLE: { name: string; tai: string; desc: string }[] = [
  { name: "門清", tai: "1", desc: "胡牌時手牌完全沒有吃、碰、或明槓（暗槓不算破壞門清）" },
  { name: "自摸", tai: "1", desc: "自己摸到的牌直接胡牌，而不是胡別人打出的牌" },
  { name: "平胡", tai: "2", desc: "門清，且胡牌的五組全部是順子（吃的組合），沒有任何刻子" },
  { name: "碰碰胡", tai: "4", desc: "五組全部是刻子／槓，沒有任何順子" },
  { name: "三暗刻", tai: "3", desc: "手牌中有 3 組暗刻（含暗槓），其餘組合不限" },
  { name: "四暗刻", tai: "5", desc: "手牌中有 4 組暗刻（含暗槓）" },
  { name: "五暗刻", tai: "16（限）", desc: "五組全部是暗刻（含暗槓），機率極低的限頂牌型" },
  { name: "混一色", tai: "4", desc: "全手牌只用同一種數字花色（萬/筒/條其中一種）加上字牌" },
  { name: "清一色", tai: "8", desc: "全手牌只用同一種數字花色，完全沒有字牌" },
  { name: "字一色", tai: "16（限）", desc: "全手牌都是字牌（東南西北、中發白），沒有任何數字牌" },
  { name: "小三元", tai: "4", desc: "三元牌（中發白）湊到 2 組刻子，剩下 1 種當作將眼（對子）" },
  { name: "大三元", tai: "8", desc: "三元牌（中發白）三種全部湊成刻子" },
  { name: "小四喜", tai: "8", desc: "風牌（東南西北）湊到 3 組刻子，剩下 1 種當作將眼" },
  { name: "大四喜", tai: "16（限）", desc: "風牌（東南西北）四種全部湊成刻子" },
  { name: "全求人", tai: "2", desc: "手牌五組中有 4 組都是吃/碰/槓叫來的（只剩將眼在手上），且是胡別人打出的牌（不是自摸）" },
  { name: "槓上開花", tai: "1", desc: "開槓後補牌摸到的那張牌正好胡牌" },
  { name: "海底撈月", tai: "1", desc: "牌堆最後一張牌被摸走或打出時正好胡牌" },
  { name: "搶槓", tai: "1", desc: "別人加槓時，那張被加上去的牌正好讓你胡牌（搶先胡掉）" },
  { name: "莊家", tai: "1", desc: "胡牌的人剛好是本局莊家，額外加計" },
  { name: "花牌", tai: "每張 1", desc: "手上收集到的花牌／季節牌，每一張都加 1 台" },
];

export function HelpModal({ onClose }: Props) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card help-card" onClick={(e) => e.stopPropagation()}>
        <h2>遊戲說明</h2>

        <section className="help-section">
          <h3>基本規則</h3>
          <ul className="help-list">
            <li>這是台灣十六張麻將：144 張牌（萬/筒/條各 1-9 ×4、東南西北 ×4、中發白 ×4、花牌 8 張），每人發 16 張，莊家多摸 1 張（17 張）開局。</li>
            <li>摸到花牌會立刻亮出來，並從牌尾補一張牌，直到補到非花牌為止。</li>
            <li>輪到你時先摸牌，接著選擇「打牌」、或如果手牌已經胡牌可以選「胡」（自摸），也可以選擇「槓」（暗槓／加槓）。</li>
            <li>
              有人打牌後，其他三家會依序判斷能不能「吃」（只有下家能吃，且只能吃用上家打出的牌）、「碰」（任何人，手上有 2
              張一樣的牌）、「槓」（任何人，手上有 3 張一樣的牌）、「胡」。
            </li>
            <li>多人同時可以動作時，優先順序是：胡 &gt; 槓／碰 &gt; 吃。打出的這張牌如果同時有多家可以胡，會「一炮多響」全部一起胡（放槍的人要付給每一位胡牌者）。</li>
            <li>加槓（把手上第 4 張加到已經碰出的刻子上）時，其他人有機會「搶槓」胡牌；暗槓則不能被搶。</li>
            <li>胡牌至少要湊滿 1 台才能宣告胡牌（無台不能胡），詳見下方台數說明。</li>
            <li>莊家自己胡牌、或流局（牌摸完沒人胡）時連莊，其他情況莊家換下一家。</li>
            <li>本遊戲目前只有東風場（不會自動輪東南西北風圈），對局數不限，比到大家滿意為止。</li>
          </ul>
        </section>

        <section className="help-section">
          <h3>台數說明（點數怎麼算）</h3>
          <p className="help-note">
            每局結束時，程式會自動列出符合的台型加總。每台 100 點，莊家身分讓台數加倍；自摸由其他三家平均分攤（每家付「台數
            ×100×倍率」），胡牌別人打出的牌則由放槍的人獨自付「台數 ×100×倍率×2」。下面是目前有支援的台型：
          </p>
          <div className="tai-table">
            {TAI_TABLE.map((t) => (
              <div key={t.name} className="tai-table-row">
                <span className="tai-table-name">{t.name}</span>
                <span className="tai-table-tai">{t.tai} 台</span>
                <span className="tai-table-desc">{t.desc}</span>
              </div>
            ))}
          </div>
          <p className="help-note">
            說明：這套規則涵蓋常見／主要台型，一些較冷門或地方規則（例如特殊的獨聽加台、七對子等）目前沒有實作，表格以外的台型本程式不會計算。
          </p>
        </section>

        <button className="btn btn-primary" onClick={onClose}>
          關閉
        </button>
      </div>
    </div>
  );
}
