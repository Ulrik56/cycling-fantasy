// Danske cykelcitater. Bruges både på 2026-siden og i Overblik.
export const CITATER = [
  { quote: "Virenque kører. Han står helt stille. Han står stille som et tysk træ i Harzen.", author: "Jørn Mader" },
  { quote: "Jeg vidste godt vi skulle køre på brosten, men jeg vidste ikke, de havde kylet dem ned fra en helikopter.", author: "Jesper Skibby" },
  { quote: "Hold kæft det blæste derude og der var også en spaniak der ikke have lært det der med at man ikke skulle pisse imod vinden. Så han pissede og jeg fik hans pis på mit ben. Så det var jeg ikke helt tilfreds med.", author: "Chris Anker Sørensen" },
  { quote: "Når jeg om aftenen går i seng, så håber jeg de er væk næste morgen, men de er der sgu stadigvæk næste morgen.", author: "Jesper Skibby" },
  { quote: "Vi er helt tossede med at cykle. Vi kan bare så gerne lide det.", author: "Chris Anker Sørensen" },
  { quote: "Han behandler cyklen som en gammel led kælling der fortjener det.", author: "Jørn Mader" },
  { quote: "Magen til selvtillid skal man lede i Scientology efter.", author: "Jørgen Mader" },
  { quote: "Der sidder han, med et underbid der kunne klare et tordenskyl...", author: "Jørn Mader" },
  { quote: "Se Mauris grin. Ja, den mand kan grine en vaskebjørn ned fra et træ...", author: "Jørn Mader" },
  { quote: "Jakob Piil hamrer mod målstregen, færgerne tuder i havnen, de ved at han er fra Svendborg!!!", author: "Jørgen Leth" },
  { quote: "Riis hænger... Riis i vanskeligheder... Riis er sat... eller er han kørt... ja, Riis er kørt... Riis er kørt fra gruppen med Indurain... Riis i udbrud..", author: "Jørgen Leth" },
  { quote: "Hvis jeg var en spåkone, ville jeg tage min spåkugle, male den gul, skrive Bjarne Riis på den, og trille den ind af Champs Elysees..", author: "Jørgen Leth" },
  { quote: "Er det ikke herligt at se så mange mænd i cykelshorts?", author: "Jørgen Mader" },
  { quote: "Den brune muskel dunker.", author: "Jørgen Leth" },
  { quote: "Livingston vil gerne give den til Armstrong, men Armstrong vil hellere have den bagfra af Hamilton.", author: "Jørgen Mader" },
  { quote: "Hans blanke isse lyner som Athenes sværd i den nedgående franske aftensol.", author: "Jørn Mader" },
  { quote: "Vi har skrevet historie. For det er simpelthen umuligt at dumme sig mere på 150 meter. Det er vi nødt til at fejre.", author: "Brian Holm" },
  { quote: "Man må håbe, at sportsdirektøren har slået ham med en cykelpumpe, da de kom til hotellet; en af de tunge, gammeldags fodpumper. Der skulle han have nogen over nakken, så han kan lære det.", author: "Brian Holm" }
];

// Samme citat hele dagen, og et nyt i morgen.
export const dagensNummer = (now = new Date()) => {
  const [y, m, d] = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' }).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000) % CITATER.length;
};
