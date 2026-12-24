param (
    [Parameter(Mandatory = $true)][string]$InputPath,
    [Parameter(Mandatory = $true)][string]$OutputPath
)

$ErrorActionPreference = 'Stop'
$request = Get-Content -Raw -Encoding UTF8 -LiteralPath $InputPath | ConvertFrom-Json

Add-Type -ReferencedAssemblies System.Speech -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Speech.Synthesis;

public static class LocalNarrator
{
    public static List<int[]> Speak(string narration, string language, string outputPath)
    {
        var progress = new List<int[]>();
        using (var speech = new SpeechSynthesizer())
        {
            string voice = null;
            foreach (var candidate in speech.GetInstalledVoices())
            {
                if (candidate.Enabled && candidate.VoiceInfo.Culture.TwoLetterISOLanguageName == language)
                {
                    voice = candidate.VoiceInfo.Name;
                    break;
                }
            }
            if (voice == null) throw new InvalidOperationException("VOICE_LANGUAGE_UNAVAILABLE");
            speech.SelectVoice(voice);
            speech.Rate = -1;
            speech.SpeakProgress += (sender, args) => progress.Add(new int[] {
                args.CharacterPosition, args.CharacterCount, (int)Math.Round(args.AudioPosition.TotalMilliseconds)
            });
            speech.SetOutputToWaveFile(outputPath);
            speech.Speak(narration);
            speech.SetOutputToNull();
        }
        return progress;
    }
}
'@

$timing = [LocalNarrator]::Speak([string]$request.text, [string]$request.language, $OutputPath)
ConvertTo-Json -InputObject @($timing.ToArray()) -Compress
