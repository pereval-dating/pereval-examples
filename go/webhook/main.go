// Command webhook verifies a signed example event without opening a port.
package main

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"os"

	"github.com/pereval-dating/pereval-go/v2"
)

func receiver(client *pereval.Client, store func(*pereval.Event) error) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
		if err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		event, err := client.Webhooks.Parse(body, r.Header.Get("X-Network-Signature"))
		if err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		// Acknowledge only after durable storage. Duplicate IDs should succeed.
		if err := store(event); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

func main() {
	const secret = "local-example-only"
	client := pereval.NewClient(pereval.Config{WebhookSecret: secret})
	inbox := make(map[string]pereval.Event)
	handle := receiver(client, func(event *pereval.Event) error {
		if _, ok := inbox[event.ID]; !ok {
			inbox[event.ID] = *event
		}
		return nil
	})
	// Simulate two deliveries of the same signed event.
	body, err := os.ReadFile("../fixtures/match-created.json")
	if err != nil {
		log.Fatal(err)
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodPost, "/events", bytes.NewReader(body))
		req.Header.Set("X-Network-Signature", fmt.Sprintf("sha256=%x", mac.Sum(nil)))
		w := httptest.NewRecorder()
		handle(w, req)
		if w.Code != http.StatusNoContent {
			log.Fatal(w.Code)
		}
	}
	if len(inbox) != 1 {
		log.Fatal("expected one stored event")
	}
	fmt.Println("stored events:", len(inbox))
}
