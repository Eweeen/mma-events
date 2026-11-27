import type { Fight, Fighter } from "@/types/event";
import { UserRound } from "lucide-react";
import Image from "next/image";

function FighterPortrait({
  fighter,
  side,
}: {
  fighter: Fighter;
  side: "red" | "blue";
}) {
  return (
    <div
      className={`w-20 shrink-0 ${side === "blue" ? "text-right" : "text-left"}`}
    >
      <div className="relative flex h-28 items-center justify-center">
        {fighter.imageUrl ? (
          <Image
            src={fighter.imageUrl}
            alt=""
            fill
            sizes="80px"
            unoptimized
            className="object-cover object-top"
          />
        ) : (
          <UserRound className="size-8 opacity-40" aria-hidden="true" />
        )}
      </div>
      {(fighter.country || fighter.countryFlagUrl) && (
        <div
          className={`flex items-center gap-1 mt-1 ${side === "blue" ? "flex-row-reverse" : ""}`}
        >
          {fighter.countryFlagUrl && (
            <Image
              src={fighter.countryFlagUrl}
              alt=""
              width={24}
              height={24}
              unoptimized
            />
          )}
          {fighter.country && (
            <span className="text-xs whitespace-nowrap">{fighter.country}</span>
          )}
        </div>
      )}
    </div>
  );
}

export default function FightItem({ fight }: { fight: Fight }) {
  const { redCorner, blueCorner, weightClass, result } = fight;
  const showPortraits = [redCorner, blueCorner].some(
    ({ imageUrl, country, countryFlagUrl }) =>
      imageUrl || country || countryFlagUrl,
  );
  const resultText =
    result?.summary ||
    [result?.method, result?.round && `Round ${result.round}`, result?.time]
      .filter(Boolean)
      .join(" · ");
  const winner =
    result?.winner === "red"
      ? redCorner.name
      : result?.winner === "blue"
        ? blueCorner.name
        : undefined;

  return (
    <div className="bg-foreground/10 p-2 rounded-md mb-4">
      {(redCorner.rank || weightClass || blueCorner.rank) && (
        <div className="flex justify-center items-center mb-1 gap-4">
          {redCorner.rank && <p>{redCorner.rank}</p>}
          {weightClass && (
            <p className="text-blue font-semibold text-center">{weightClass}</p>
          )}
          {blueCorner.rank && <p>{blueCorner.rank}</p>}
        </div>
      )}

      <div className="flex justify-between items-center gap-2">
        {showPortraits && <FighterPortrait fighter={redCorner} side="red" />}
        <div className="min-w-0 flex-1 flex flex-col items-center text-center wrap-break-word">
          {[redCorner, blueCorner].map((fighter, index) => (
            <div key={index}>
              {index === 1 && <p>VS</p>}
              {fighter.url ? (
                <a
                  href={fighter.url}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:underline"
                >
                  {fighter.name}
                </a>
              ) : (
                <p>{fighter.name}</p>
              )}
            </div>
          ))}
        </div>
        {showPortraits && <FighterPortrait fighter={blueCorner} side="blue" />}
      </div>

      {(winner || resultText) && (
        <div className="text-sm text-center mt-2">
          {winner && !result?.summary && (
            <p className="font-semibold">Victoire de {winner}</p>
          )}
          {resultText && <p>{resultText}</p>}
        </div>
      )}
    </div>
  );
}
