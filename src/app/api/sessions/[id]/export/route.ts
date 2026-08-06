import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { buildSessionReport } from "@/lib/session-report";

/**
 * Выгрузка результатов игры в CSV.
 *
 * Два неочевидных требования Excel в русской локали:
 * разделитель — точка с запятой, а не запятая (иначе всё попадает в один
 * столбец), и файл начинается с BOM (иначе кириллица открывается кракозябрами).
 */
const SEPARATOR = ";";
// Строим из кода символа, а не пишем literal: BOM невидим в исходнике
// и молча теряется при переформатировании файла
const BOM = String.fromCharCode(0xfeff);

const TYPE_LABELS: Record<string, string> = {
  SINGLE: "один ответ",
  MULTIPLE: "несколько ответов",
  TEXT: "свободный ввод",
};

function escape(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function row(cells: (string | number | null)[]): string {
  return cells.map(escape).join(SEPARATOR);
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/sessions/[id]/export">,
) {
  // Явный отказ, а не requireRole: тот переадресует в кабинет, и клиент,
  // запросивший CSV, молча получил бы HTML-страницу вместо файла или ошибки
  const user = await getCurrentUser();
  if (!user || user.role !== "ORGANIZER") {
    return NextResponse.json(
      { message: "Нужны права организатора" },
      { status: 403 },
    );
  }

  const { id } = await params;

  const report = await buildSessionReport(id, user.userId);
  if (!report) {
    return NextResponse.json({ message: "Игра не найдена" }, { status: 404 });
  }

  const lines: string[] = [];

  lines.push(row(["Квиз", report.quizTitle]));
  lines.push(row(["Код комнаты", report.code]));
  lines.push(
    row([
      "Дата",
      (report.startedAt ?? report.endedAt)?.toLocaleString("ru-RU") ?? "",
    ]),
  );
  lines.push(row(["Участников", report.participantCount]));
  lines.push(row(["Вопросов", report.questionCount]));
  lines.push("");

  lines.push(
    row([
      "Место",
      "Участник",
      "Баллы",
      "Верных",
      "Ответов",
      "Среднее время, с",
    ]),
  );
  for (const participant of report.participants) {
    lines.push(
      row([
        participant.place,
        participant.nickname,
        participant.score,
        participant.correctCount,
        participant.answeredCount,
        participant.avgResponseMs === null
          ? ""
          : // Запятая как десятичный разделитель — иначе Excel в русской
            // локали прочитает 8.4 как текст, а не как число
            (participant.avgResponseMs / 1000).toFixed(1).replace(".", ","),
      ]),
    );
  }

  lines.push("");
  lines.push(
    row([
      "№",
      "Вопрос",
      "Тип",
      "Ответили",
      "Верно",
      "Доля верных, %",
      "Среднее время, с",
    ]),
  );
  for (const question of report.questions) {
    lines.push(
      row([
        question.order,
        question.text,
        TYPE_LABELS[question.type] ?? question.type,
        question.answeredCount,
        question.correctCount,
        question.correctShare === null
          ? ""
          : Math.round(question.correctShare * 100),
        question.avgResponseMs === null
          ? ""
          : (question.avgResponseMs / 1000).toFixed(1).replace(".", ","),
      ]),
    );
  }

  const filename = `quizvk-${report.code}.csv`;

  return new NextResponse(BOM + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
