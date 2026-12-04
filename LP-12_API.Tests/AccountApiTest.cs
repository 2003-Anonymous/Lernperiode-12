using System.Net;
using System.Net.Http.Json;

using LP_12_API.Models;

using Microsoft.Extensions.DependencyInjection;

namespace LP_12_API.Tests;

[Trait("Category", "Integration")]
public class AccountApiTests : IClassFixture<CasinoApiFactory>
{
    private readonly CasinoApiFactory _factory;

    public AccountApiTests(CasinoApiFactory factory) => _factory = factory;

    private async Task<HttpClient> LoginAsync(string username, string password)
    {
        var client = _factory.CreateClient();
        var response = await client.PostAsJsonAsync("/Account/login", new LoginRequest(username, password));
        response.EnsureSuccessStatusCode();
        return client;
    }

    [Fact] // #12
    public async Task Health_DatenbankErreichbar_Gibt200Healthy()
    {
        var response = await _factory.CreateClient().GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }

    [Fact] // #13, #16
    public async Task Login_RichtigesPasswort_Gibt200OhnePasswort()
    {
        var response = await _factory.CreateClient()
            .PostAsJsonAsync("/Account/login", new LoginRequest("user", "user123"));
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.DoesNotContain("password", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("$2", body);
    }

    [Fact] // #13
    public async Task Login_FalschesPasswort_Gibt401()
    {
        var response = await _factory.CreateClient()
            .PostAsJsonAsync("/Account/login", new LoginRequest("user", "falsch"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact] // #14
    public async Task Me_OhneLogin_Gibt401()
    {
        var response = await _factory.CreateClient().GetAsync("/Account/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact] // #14
    public async Task Me_NachLogin_GibtEigenesKontoMitGuthaben()
    {
        var client = await LoginAsync("user", "user123");

        var me = await client.GetFromJsonAsync<AccountDto>("/Account/me");

        Assert.Equal("user", me!.Username);
        Assert.Equal(500, me.Balance);
    }

    [Fact] // #16
    public async Task Register_NeuerName_Gibt201AlsUserMitStartguthaben()
    {
        var name = "test_" + Guid.NewGuid().ToString("N")[..8];

        var response = await _factory.CreateClient()
            .PostAsJsonAsync("/Account/register", new RegisterRequest(name, "geheim123"));
        var account = await response.Content.ReadFromJsonAsync<AccountDto>();

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal("User", account!.Role);
        Assert.Equal(1000, account.Balance);
    }

    [Fact] // #16
    public async Task Register_NameVergeben_Gibt409()
    {
        var response = await _factory.CreateClient()
            .PostAsJsonAsync("/Account/register", new RegisterRequest("user", "geheim123"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact] // #16
    public async Task AlleKonten_AlsUser_Gibt403()
    {
        var client = await LoginAsync("user", "user123");

        var response = await client.GetAsync("/Account");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact] // #16
    public async Task AlleKonten_AlsAdmin_Gibt200OhnePasswoerter()
    {
        var client = await LoginAsync("admin", "admin123");

        var response = await client.GetAsync("/Account");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.DoesNotContain("$2", body);
    }

    [Fact] // #13
    public async Task Logout_DanachMe_Gibt401()
    {
        var client = await LoginAsync("user", "user123");

        await client.PostAsync("/Account/logout", null);
        var response = await client.GetAsync("/Account/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    private async Task<HttpClient> RegisterNewAsync()
    {
        var client = _factory.CreateClient();
        var name = "test_" + Guid.NewGuid().ToString("N")[..8];
        var response = await client.PostAsJsonAsync("/Account/register", new RegisterRequest(name, "geheim123"));
        response.EnsureSuccessStatusCode();
        return client;
    }

    [Fact] // Guthaben speichern
    public async Task Balance_Einsatz_ZiehtAbUndSpeichert()
    {
        var client = await RegisterNewAsync();

        var response = await client.PostAsJsonAsync("/Account/me/balance", new BalanceChangeRequest(-5));
        var me = await client.GetFromJsonAsync<AccountDto>("/Account/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(995, me!.Balance);
    }

    [Fact] // Guthaben speichern
    public async Task Balance_Gewinn_SchreibtGut()
    {
        var client = await RegisterNewAsync();

        var response = await client.PostAsJsonAsync("/Account/me/balance", new BalanceChangeRequest(20));
        var account = await response.Content.ReadFromJsonAsync<AccountDto>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1020, account!.Balance);
    }

    [Fact] // Guthaben speichern
    public async Task Balance_ZuWenigGuthaben_Gibt400UndBleibtGleich()
    {
        var client = await RegisterNewAsync();

        var response = await client.PostAsJsonAsync("/Account/me/balance", new BalanceChangeRequest(-1001));
        var me = await client.GetFromJsonAsync<AccountDto>("/Account/me");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(1000, me!.Balance);
    }

    [Fact] // Guthaben speichern
    public async Task Balance_OhneLogin_Gibt401()
    {
        var response = await _factory.CreateClient()
            .PostAsJsonAsync("/Account/me/balance", new BalanceChangeRequest(-5));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    private async Task<string> CreateCodeAsync(double amount, int? maxUses = null)
    {
        var code = "T" + Guid.NewGuid().ToString("N")[..10].ToUpperInvariant();
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CasinoContext>();
        db.RedeemCodes.Add(new RedeemCode { Code = code, Amount = amount, MaxUses = maxUses, IsActive = true });
        await db.SaveChangesAsync();
        return code;
    }

    [Fact] // #98
    public async Task Redeem_GueltigerCode_SchreibtBetragGut()
    {
        var client = await RegisterNewAsync();
        var code = await CreateCodeAsync(250);

        var response = await client.PostAsJsonAsync("/Account/me/redeem", new RedeemRequest(code.ToLowerInvariant()));
        var me = await client.GetFromJsonAsync<AccountDto>("/Account/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1250, me!.Balance);
    }

    [Fact] // #98
    public async Task Redeem_ZweimalEinloesen_Gibt400UndNurEinmalGeld()
    {
        var client = await RegisterNewAsync();
        var code = await CreateCodeAsync(250);

        var first = await client.PostAsJsonAsync("/Account/me/redeem", new RedeemRequest(code));
        var second = await client.PostAsJsonAsync("/Account/me/redeem", new RedeemRequest(code));
        var me = await client.GetFromJsonAsync<AccountDto>("/Account/me");

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, second.StatusCode);
        Assert.Equal(1250, me!.Balance);
    }

    [Fact] // #98
    public async Task Redeem_CodeAufgebraucht_Gibt400()
    {
        var code = await CreateCodeAsync(100, maxUses: 1);
        var first = await RegisterNewAsync();
        var second = await RegisterNewAsync();

        var ok = await first.PostAsJsonAsync("/Account/me/redeem", new RedeemRequest(code));
        var rejected = await second.PostAsJsonAsync("/Account/me/redeem", new RedeemRequest(code));

        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
    }

    [Fact] // #98
    public async Task Redeem_UnbekannterCode_Gibt400()
    {
        var client = await RegisterNewAsync();

        var response = await client.PostAsJsonAsync("/Account/me/redeem", new RedeemRequest("GIBTESNICHT"));
        var me = await client.GetFromJsonAsync<AccountDto>("/Account/me");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(1000, me!.Balance);
    }

    [Fact] // #98
    public async Task Redeem_OhneLogin_Gibt401()
    {
        var response = await _factory.CreateClient()
            .PostAsJsonAsync("/Account/me/redeem", new RedeemRequest("WELCOME500"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact] // #98
    public async Task Redeem_ZuVieleVersuche_Gibt429()
    {
        var client = await RegisterNewAsync();

        for (var i = 0; i < 5; i++)
        {
            await client.PostAsJsonAsync("/Account/me/redeem", new RedeemRequest("FALSCH" + i));
        }
        var sixth = await client.PostAsJsonAsync("/Account/me/redeem", new RedeemRequest("FALSCH6"));

        Assert.Equal(HttpStatusCode.TooManyRequests, sixth.StatusCode);
    }
}