#property strict
#property description "Pushes MT5 candle data to the local Gold Auto Analysis server."

input string InpEndpoint = "http://127.0.0.1:8787/api/mt5/candles";
input string InpPushToken = "";
input string InpSymbol = "";
input ENUM_TIMEFRAMES InpTimeframe = PERIOD_CURRENT;
input bool InpPushAllSupportedTimeframes = true;
input int InpBars = 200;
input int InpPushSeconds = 10;

string ResolveSymbol()
{
   if(StringLen(InpSymbol) > 0)
      return InpSymbol;

   return _Symbol;
}

ENUM_TIMEFRAMES ResolveTimeframe()
{
   if(InpTimeframe != PERIOD_CURRENT)
      return InpTimeframe;

   return (ENUM_TIMEFRAMES)_Period;
}

string IntervalText(ENUM_TIMEFRAMES timeframe)
{
   if(timeframe == PERIOD_M1)
      return "1min";
   if(timeframe == PERIOD_M3)
      return "3min";
   if(timeframe == PERIOD_M5)
      return "5min";
   if(timeframe == PERIOD_M15)
      return "15min";
   if(timeframe == PERIOD_M30)
      return "30min";
   if(timeframe == PERIOD_H1)
      return "1h";
   if(timeframe == PERIOD_H4)
      return "4h";
   if(timeframe == PERIOD_D1)
      return "1day";

   return "";
}

string CandleJson(const MqlRates &rate, const string symbol, const string interval)
{
   return StringFormat(
      "{\"symbol\":\"%s\",\"interval\":\"%s\",\"time\":%I64d,\"open\":%.5f,\"high\":%.5f,\"low\":%.5f,\"close\":%.5f,\"volume\":%I64d}",
      symbol,
      interval,
      (long)rate.time,
      rate.open,
      rate.high,
      rate.low,
      rate.close,
      (long)rate.tick_volume
   );
}

string BuildPayload(const ENUM_TIMEFRAMES timeframe, int &copiedBars)
{
   const string symbol = ResolveSymbol();
   const string interval = IntervalText(timeframe);
   copiedBars = 0;

   if(interval == "")
   {
      Print("GoldAutoAnalysisBridge: unsupported timeframe. Use M1, M3, M5, M15, M30, H1, H4, or D1.");
      return "";
   }

   MqlRates rates[];
   ArraySetAsSeries(rates, false);

   const int copied = CopyRates(symbol, timeframe, 0, InpBars, rates);
   copiedBars = copied;
   if(copied <= 0)
   {
      Print("GoldAutoAnalysisBridge: CopyRates failed for symbol=", symbol, " timeframe=", EnumToString(timeframe), " error=", GetLastError());
      return "";
   }

   string payload = StringFormat("{\"symbol\":\"%s\",\"interval\":\"%s\",\"candles\":[", symbol, interval);

   for(int index = 0; index < copied; index++)
   {
      if(index > 0)
         payload += ",";

      payload += CandleJson(rates[index], symbol, interval);
   }

   payload += "]}";
   return payload;
}

string EndpointWithToken()
{
   if(StringLen(InpPushToken) == 0)
      return InpEndpoint;

   if(StringFind(InpEndpoint, "?") >= 0)
      return InpEndpoint + "&token=" + InpPushToken;

   return InpEndpoint + "?token=" + InpPushToken;
}

void PushCandlesForTimeframe(const ENUM_TIMEFRAMES timeframe)
{
   int copiedBars = 0;
   const string payload = BuildPayload(timeframe, copiedBars);
   if(payload == "")
   {
      Print("GoldAutoAnalysisBridge: no candle data copied from MT5.");
      return;
   }

   char data[];
   char result[];
   string resultHeaders;
   StringToCharArray(payload, data, 0, StringLen(payload), CP_UTF8);

   const string headers = "Content-Type: application/json\r\n";
   const int status = WebRequest("POST", EndpointWithToken(), headers, 5000, data, result, resultHeaders);

   if(status == -1)
   {
      Print("GoldAutoAnalysisBridge: WebRequest failed. Error=", GetLastError());
      return;
   }

   Print("GoldAutoAnalysisBridge: pushed ", copiedBars, " ", IntervalText(timeframe), " bars. HTTP status=", status);
}

void PushCandles()
{
   if(InpPushAllSupportedTimeframes)
   {
      ENUM_TIMEFRAMES frames[8] = { PERIOD_M1, PERIOD_M3, PERIOD_M5, PERIOD_M15, PERIOD_M30, PERIOD_H1, PERIOD_H4, PERIOD_D1 };

      for(int index = 0; index < 8; index++)
         PushCandlesForTimeframe(frames[index]);

      return;
   }

   PushCandlesForTimeframe(ResolveTimeframe());
}

int OnInit()
{
   EventSetTimer(MathMax(1, InpPushSeconds));
   PushCandles();
   return INIT_SUCCEEDED;
}

void OnTimer()
{
   PushCandles();
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}
