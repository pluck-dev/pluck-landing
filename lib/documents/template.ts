import { formatWon, koreanAmount, longDate } from "./format";

/**
 * Default 외주 개발 계약서 clauses (light markdown, see body.tsx).
 * It is a starting template, not legal advice: the admin editor says so and the owner
 * reviews every contract before sending. Numbers/percentages come from the form.
 */
export type ContractTemplateInput = {
  providerName: string;
  clientName: string;
  title: string;
  total: number;
  depositPercent: number;
  warrantyMonths: number;
  court: string;
  termStart: string | null;
  termEnd: string | null;
};

export const CONTRACT_TEMPLATE_NOTE =
  "기본 템플릿이에요. 프로젝트마다 범위·금액·기간을 확인하고, 금액이 크거나 조건이 특수하면 법률 전문가 검토를 받아 주세요.";

export function contractTemplate(input: ContractTemplateInput) {
  const deposit = clampPercent(input.depositPercent);
  const balance = 100 - deposit;
  const depositAmount = Math.round((input.total * deposit) / 100);
  const balanceAmount = input.total - depositAmount;
  const client = input.clientName || "발주자";
  const provider = input.providerName || "플럭(PLUCK)";
  const project = input.title || "소프트웨어 개발";
  const term =
    input.termStart && input.termEnd
      ? `${longDate(input.termStart)}부터 ${longDate(input.termEnd)}까지`
      : "별도로 합의한 일정에 따른다";

  const amountLine = `1. 계약 금액은 ${koreanAmount(input.total)}(${formatWon(input.total)}, 부가가치세 포함)으로 한다.`;
  const payment =
    deposit >= 100
      ? [
          // 선금 100% (오너 규칙: 공급가 500만원 미만): no 잔금 sentence at all.
          amountLine,
          `2. "갑"은 계약 금액 전액(100%)인 ${formatWon(input.total)}을 선금으로 계약 체결일로부터 7일 이내에 지급한다.`,
          "3. 대금은 \"을\"이 지정한 계좌로 지급하며, \"을\"은 대금 수령 시 세금계산서를 발행한다.",
        ]
      : deposit > 0
      ? [
          amountLine,
          `2. 선금: 계약 금액의 ${deposit}%인 ${formatWon(depositAmount)}을 계약 체결일로부터 7일 이내에 지급한다.`,
          `3. 잔금: 계약 금액의 ${balance}%인 ${formatWon(balanceAmount)}을 제6조의 검수 완료일로부터 7일 이내에 지급한다.`,
          "4. 대금은 \"을\"이 지정한 계좌로 지급하며, \"을\"은 대금 수령 시 세금계산서를 발행한다.",
        ]
      : [
          `1. 계약 금액은 ${koreanAmount(input.total)}(${formatWon(input.total)}, 부가가치세 포함)으로 한다.`,
          "2. 대금은 제6조의 검수 완료일로부터 7일 이내에 일시불로 지급한다.",
          "3. 대금은 \"을\"이 지정한 계좌로 지급하며, \"을\"은 대금 수령 시 세금계산서를 발행한다.",
        ];

  const warranty =
    input.warrantyMonths > 0
      ? `1. "을"은 검수 완료일로부터 ${input.warrantyMonths}개월 동안, 계약 범위 안에서 발생한 결함(버그)을 무상으로 수정한다.`
      : "1. 하자보수 기간은 따로 두지 않으며, 검수 완료 후의 수정은 별도 협의한다.";

  return [
    `## 제1조 (목적)`,
    `이 계약은 ${client}(이하 "갑")이 ${provider}(이하 "을")에게 의뢰한 "${project}"(이하 "본 프로젝트")의 개발 업무에 관하여 "갑"과 "을"의 권리와 의무를 정하는 것을 목적으로 한다.`,
    ``,
    `## 제2조 (업무 범위)`,
    `1. "을"이 수행할 업무의 범위는 이 계약서에 첨부된 견적 내역(품목)과 양 당사자가 서면(전자우편 포함)으로 합의한 요구사항으로 한다.`,
    `2. 업무 범위에 없는 기능의 추가나 변경은 양 당사자가 협의하여 일정과 금액을 다시 정한다.`,
    ``,
    `## 제3조 (계약 기간)`,
    `계약 기간은 ${term}. 다만 "갑"의 자료 제공 지연이나 요구사항 변경으로 일정이 늦어지는 경우 그 기간만큼 연장된 것으로 본다.`,
    ``,
    `## 제4조 (대금 및 지급 방법)`,
    ...payment,
    ``,
    `## 제5조 (자료 제공과 협조)`,
    `"갑"은 본 프로젝트에 필요한 자료(문구, 이미지, 계정, 외부 서비스 정보 등)를 "을"이 요청한 때에 제공하고, 업무 진행에 필요한 확인에 성실히 협조한다.`,
    ``,
    `## 제6조 (검수)`,
    `1. "을"이 결과물을 납품하면 "갑"은 납품일로부터 7일 이내에 검수하고 그 결과를 서면으로 알린다.`,
    `2. 검수에서 계약 범위와 다른 점이 발견되면 "을"은 이를 보완하여 다시 납품한다.`,
    `3. 제1항의 기간 안에 "갑"이 의견을 주지 않으면 검수가 완료된 것으로 본다.`,
    ``,
    `## 제7조 (지식재산권)`,
    `1. 본 프로젝트의 결과물과 소스코드에 대한 권리는 "갑"이 계약 금액을 모두 지급한 때에 "갑"에게 이전되며, "을"은 그때 소스코드 일체를 "갑"에게 인도한다.`,
    `2. "을"이 본 프로젝트 이전부터 보유하던 기술, 범용 라이브러리, 오픈소스는 제1항에서 제외되며 "갑"은 결과물 이용에 필요한 범위에서 이를 무상으로 사용할 수 있다.`,
    `3. "을"은 "갑"이 동의한 경우에 한하여 결과물을 포트폴리오로 소개할 수 있다.`,
    ``,
    `## 제8조 (비밀유지)`,
    `양 당사자는 이 계약을 이행하면서 알게 된 상대방의 영업상·기술상 정보를 상대방의 동의 없이 제3자에게 누설하거나 계약 목적 외로 사용하지 않는다. 이 의무는 계약이 끝난 뒤에도 2년간 유지된다.`,
    ``,
    `## 제9조 (하자보수)`,
    warranty,
    `2. "갑"의 임의 수정, 외부 서비스의 정책 변경이나 장애, 계약 범위 밖의 사용으로 생긴 문제는 하자보수 대상에서 제외한다.`,
    ``,
    `## 제10조 (계약 해지)`,
    `1. 일방이 이 계약을 위반하고 상대방의 서면 시정 요구를 받은 뒤 14일 이내에 시정하지 않으면 상대방은 계약을 해지할 수 있다.`,
    deposit >= 100
      ? `2. 계약이 중도에 해지되는 경우 양 당사자는 해지 시점까지 "을"이 수행한 업무에 해당하는 대금을 기준으로 이미 지급된 대금을 정산하고, "을"은 그때까지의 결과물을 "갑"에게 인도한다.`
      : `2. 계약이 중도에 해지되는 경우 "갑"은 해지 시점까지 "을"이 수행한 업무에 해당하는 대금을 정산하여 지급하고, "을"은 그때까지의 결과물을 "갑"에게 인도한다.`,
    ``,
    `## 제11조 (손해배상)`,
    `일방이 고의 또는 과실로 이 계약을 위반하여 상대방에게 손해를 입힌 경우 그 손해를 배상한다. 다만 배상액은 특별한 사정이 없는 한 계약 금액을 넘지 않는다.`,
    ``,
    `## 제12조 (분쟁 해결)`,
    `이 계약과 관련하여 분쟁이 생기면 양 당사자는 먼저 협의로 해결하고, 협의가 되지 않으면 ${input.court || "서울중앙지방법원"}을 제1심 관할 법원으로 한다.`,
    ``,
    `## 제13조 (기타)`,
    `1. 이 계약에서 정하지 않은 사항은 양 당사자가 협의하여 정하고, 협의가 되지 않으면 관련 법령과 일반 상관례에 따른다.`,
    `2. 이 계약은 전자 문서로 작성하며, 양 당사자의 전자서명으로 체결된 것으로 본다. 각 당사자는 서명된 문서(PDF)를 보관한다.`,
  ].join("\n");
}

function clampPercent(value: number) {
  const n = Math.round(Number(value) || 0);
  return Math.min(100, Math.max(0, n));
}
