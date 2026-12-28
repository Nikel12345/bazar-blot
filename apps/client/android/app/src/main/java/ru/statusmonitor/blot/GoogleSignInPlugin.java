package ru.statusmonitor.blot;

import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/**
 * Вход Google средствами Android: внутри приложения (WebView) окно входа с сайта Google не открывает.
 * Отдаёт игре ID-токен, выданный веб-клиенту игры (serverClientId), — его проверяет сервер.
 * Android-клиент в Google Cloud нужен только для разрешения: Google сверяет имя пакета и SHA-1 подписи.
 */
@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {

    @PluginMethod
    public void signIn(PluginCall call) {
        String serverClientId = call.getString("serverClientId");
        if (serverClientId == null || serverClientId.isEmpty()) {
            call.reject("serverClientId is required");
            return;
        }
        // Кнопочный вариант входа: каждый раз показывает выбор аккаунта, как и на сайте.
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(serverClientId).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();

        CredentialManager.create(getContext()).getCredentialAsync(
            getActivity(),
            request,
            null,
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse response) {
                    Credential credential = response.getCredential();
                    if (credential instanceof CustomCredential
                        && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                        JSObject result = new JSObject();
                        result.put("idToken", GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken());
                        call.resolve(result);
                    } else {
                        call.reject("Unexpected credential type: " + credential.getType());
                    }
                }

                @Override
                public void onError(GetCredentialException error) {
                    // Закрыл окно сам — не ошибка, игре достаточно знать, что входа не было.
                    // no-account — на телефоне нет аккаунта Google, игра попросит его добавить.
                    String code = error instanceof GetCredentialCancellationException
                        ? "canceled"
                        : error instanceof NoCredentialException ? "no-account" : error.getType();
                    call.reject(String.valueOf(error.getMessage()), code, error);
                }
            }
        );
    }
}
