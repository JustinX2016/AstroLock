package types

import (
	"testing"

	"gno.land/p/nt/uassert/v0"
)

func TestValidateAdapterID(t *testing.T) {
	uassert.NoError(t, ValidateAdapterID("gnoswap"))
	uassert.NoError(t, ValidateAdapterID("gnoswap-v1_main"))
	uassert.Error(t, ValidateAdapterID("a"))
	uassert.Error(t, ValidateAdapterID("GnoSwap"))
	uassert.Error(t, ValidateAdapterID("gno/swap"))
}

func TestValidateText(t *testing.T) {
	uassert.NoError(t, ValidateText("GNOT/GNS Liquidity Lock", "Locked for 1 year to guarantee community safety."))
	uassert.Error(t, ValidateText("bad\x00title", "ok"))
	uassert.Error(t, ValidateText("bad\x7ftitle", "ok"))
	uassert.Error(t, ValidateText("bad\u0085title", "ok"))
	uassert.Error(t, ValidateText("ok", "bad\u2028desc"))
	uassert.Error(t, ValidateText("bad\xffutf8", "ok"))
}

func TestEscapeJSON(t *testing.T) {
	got := EscapeJSON(`hello "gno"\world` + "\nline2\x7f\u0085\u2028\u2029")
	uassert.Equal(t, `hello \"gno\"\\world\nline2\u2028\u2029`, got)
}

func TestTruncateTitle(t *testing.T) {
	long := "AstroLock-1234567890-1234567890-1234567890-1234567890-1234567890-1234567890-EXTRA-END"
	trimmed := TruncateTitle(long)
	uassert.True(t, len(trimmed) <= MaxTitleLen)
	// Multi-byte UTF-8 boundary check: 26 * 3-byte chars = 78 bytes, adding another exceeds 80
	mb := ""
	for i := 0; i < 30; i++ {
		mb += "đ"
	}
	trimmedMB := TruncateTitle(mb)
	uassert.True(t, len(trimmedMB) <= MaxTitleLen)
	uassert.NoError(t, ValidateText(trimmedMB, "ok"))
}
